import { describe, expect, it } from "vitest";
import { verifyPasskeyAssertion } from "../../src/core/passkey.js";

function toB64Url(buf: ArrayBuffer | Uint8Array): string {
  const bytes = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
  return Buffer.from(bytes).toString("base64url");
}

function rawEcdsaToDer(raw: Uint8Array): Uint8Array {
  const encodeInt = (part: Uint8Array): Uint8Array => {
    let i = 0;
    while (i < part.length - 1 && part[i] === 0) i++;
    let sliced = part.slice(i);
    if (sliced[0] & 0x80) {
      const padded = new Uint8Array(sliced.length + 1);
      padded.set(sliced, 1);
      sliced = padded;
    }
    const out = new Uint8Array(2 + sliced.length);
    out[0] = 0x02;
    out[1] = sliced.length;
    out.set(sliced, 2);
    return out;
  };
  const r = encodeInt(raw.slice(0, 32));
  const s = encodeInt(raw.slice(32, 64));
  const der = new Uint8Array(2 + r.length + s.length);
  der[0] = 0x30;
  der[1] = r.length + s.length;
  der.set(r, 2);
  der.set(s, 2 + r.length);
  return der;
}

describe("Round 42: WebAuthn Passkey Assertion Verification", () => {
  it("verifies a valid ECDSA P-256 assertion and rejects origin/challenge tampering", async () => {
    const keyPair = await crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, ["sign", "verify"]);
    const spki = await crypto.subtle.exportKey("spki", keyPair.publicKey);
    const challenge = "test-challenge-round42";
    const origin = "https://anny-bre.pages.dev";
    const rpId = "anny-bre.pages.dev";

    const clientData = new TextEncoder().encode(JSON.stringify({ type: "webauthn.get", challenge, origin }));
    const rpHash = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(rpId)));
    const authData = new Uint8Array(37);
    authData.set(rpHash, 0);
    authData[32] = 0x05; // UP + UV
    authData[36] = 2; // counter = 2

    const cdHash = new Uint8Array(await crypto.subtle.digest("SHA-256", clientData));
    const payload = new Uint8Array(authData.length + cdHash.length);
    payload.set(authData, 0);
    payload.set(cdHash, authData.length);

    const rawSig = new Uint8Array(await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, keyPair.privateKey, payload));
    const derSig = rawEcdsaToDer(rawSig);

    const ok = await verifyPasskeyAssertion({
      clientDataJSON: toB64Url(clientData),
      authenticatorData: toB64Url(authData),
      signature: toB64Url(derSig),
      publicKeySpkiB64Url: toB64Url(spki),
      expectedChallenge: challenge,
      expectedOrigin: origin,
      expectedRpId: rpId,
      storedCounter: 1,
    });
    expect(ok).toEqual({ ok: true, newCounter: 2 });

    const replay = await verifyPasskeyAssertion({
      clientDataJSON: toB64Url(clientData),
      authenticatorData: toB64Url(authData),
      signature: toB64Url(derSig),
      publicKeySpkiB64Url: toB64Url(spki),
      expectedChallenge: challenge,
      expectedOrigin: origin,
      expectedRpId: rpId,
      storedCounter: 2,
    });
    expect(replay.ok).toBe(false);

    const badOrigin = await verifyPasskeyAssertion({
      clientDataJSON: toB64Url(clientData),
      authenticatorData: toB64Url(authData),
      signature: toB64Url(derSig),
      publicKeySpkiB64Url: toB64Url(spki),
      expectedChallenge: challenge,
      expectedOrigin: "https://evil.example",
      expectedRpId: rpId,
      storedCounter: 1,
    });
    expect(badOrigin.ok).toBe(false);
  });
});
