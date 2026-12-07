function b64UrlToBytes(b64u: string): Uint8Array {
  const pad = b64u.length % 4 === 0 ? "" : "=".repeat(4 - (b64u.length % 4));
  const b64 = b64u.replace(/-/g, "+").replace(/_/g, "/") + pad;
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

function toArrayBuffer(bytes: Uint8Array): ArrayBuffer {
  return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
}

/**
 * Converts an ASN.1 DER ECDSA P-256 signature into a fixed 64-byte IEEE P1363 (r || s) buffer
 * expected by Web Crypto `crypto.subtle.verify`.
 */
export function derToRawEcdsa(der: Uint8Array): Uint8Array | null {
  if (der.length < 8 || der[0] !== 0x30) return null;
  let offset = 2;
  if (der[1] & 0x80) {
    offset = 2 + (der[1] & 0x7f);
  }
  if (offset + 2 >= der.length || der[offset] !== 0x02) return null;
  const rLen = der[offset + 1];
  const rStart = offset + 2;
  const rEnd = rStart + rLen;
  if (rEnd + 2 >= der.length || der[rEnd] !== 0x02) return null;
  const sLen = der[rEnd + 1];
  const sStart = rEnd + 2;
  const sEnd = sStart + sLen;
  if (sEnd > der.length) return null;

  const copyCoord = (src: Uint8Array): Uint8Array | null => {
    let s = src;
    while (s.length > 32 && s[0] === 0x00) s = s.slice(1);
    if (s.length > 32) return null;
    const out = new Uint8Array(32);
    out.set(s, 32 - s.length);
    return out;
  };

  const r = copyCoord(der.slice(rStart, rEnd));
  const s = copyCoord(der.slice(sStart, sEnd));
  if (!r || !s) return null;
  const raw = new Uint8Array(64);
  raw.set(r, 0);
  raw.set(s, 32);
  return raw;
}

export function parseAndVerifyClientData(
  clientDataB64Url: string,
  expectedType: "webauthn.create" | "webauthn.get",
  expectedChallenge: string,
  expectedOrigin: string
): { ok: true; bytes: Uint8Array } | { ok: false; error: string } {
  try {
    const bytes = b64UrlToBytes(clientDataB64Url);
    const json = JSON.parse(new TextDecoder().decode(bytes)) as {
      type?: string;
      challenge?: string;
      origin?: string;
    };
    if (json.type !== expectedType) return { ok: false, error: `Invalid clientData type: ${json.type}` };
    if (json.challenge !== expectedChallenge) return { ok: false, error: "Challenge mismatch" };
    if (json.origin !== expectedOrigin) return { ok: false, error: `Origin mismatch: ${json.origin}` };
    return { ok: true, bytes };
  } catch {
    return { ok: false, error: "Malformed clientDataJSON" };
  }
}

/**
 * Verifies a WebAuthn assertion (`authenticatorData || SHA-256(clientDataJSON)`)
 * using pure Web Crypto ECDSA P-256 (`spki` public key).
 */
export async function verifyPasskeyAssertion(params: {
  clientDataJSON: string;
  authenticatorData: string;
  signature: string;
  publicKeySpkiB64Url: string;
  expectedChallenge: string;
  expectedOrigin: string;
  expectedRpId: string;
  storedCounter: number;
}): Promise<{ ok: true; newCounter: number } | { ok: false; error: string }> {
  const cd = parseAndVerifyClientData(
    params.clientDataJSON,
    "webauthn.get",
    params.expectedChallenge,
    params.expectedOrigin
  );
  if (!cd.ok) return cd;

  const authData = b64UrlToBytes(params.authenticatorData);
  if (authData.length < 37) return { ok: false, error: "authenticatorData too short" };

  // Verify RP ID SHA-256 hash
  const rpHash = new Uint8Array(
    await crypto.subtle.digest("SHA-256", new TextEncoder().encode(params.expectedRpId))
  );
  for (let i = 0; i < 32; i++) {
    if (authData[i] !== rpHash[i]) return { ok: false, error: "RP ID hash mismatch" };
  }

  // User Present flag (bit 0)
  if ((authData[32] & 0x01) === 0) return { ok: false, error: "User presence bit missing" };

  const newCounter =
    ((authData[33] << 24) | (authData[34] << 16) | (authData[35] << 8) | authData[36]) >>> 0;
  if (params.storedCounter > 0 && newCounter <= params.storedCounter) {
    return { ok: false, error: "Passkey counter did not advance (possible clone)" };
  }

  const derSig = b64UrlToBytes(params.signature);
  const rawSig = derToRawEcdsa(derSig);
  if (!rawSig) return { ok: false, error: "Invalid ECDSA signature encoding" };

  const cdHash = new Uint8Array(await crypto.subtle.digest("SHA-256", toArrayBuffer(cd.bytes)));
  const signedPayload = new Uint8Array(authData.length + cdHash.length);
  signedPayload.set(authData, 0);
  signedPayload.set(cdHash, authData.length);

  try {
    const spkiBytes = b64UrlToBytes(params.publicKeySpkiB64Url);
    const key = await crypto.subtle.importKey(
      "spki",
      toArrayBuffer(spkiBytes),
      { name: "ECDSA", namedCurve: "P-256" },
      false,
      ["verify"]
    );
    const verified = await crypto.subtle.verify(
      { name: "ECDSA", hash: "SHA-256" },
      key,
      toArrayBuffer(rawSig),
      toArrayBuffer(signedPayload)
    );
    if (!verified) return { ok: false, error: "Passkey signature verification failed" };
    return { ok: true, newCounter };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "Key import/verify failed" };
  }
}
