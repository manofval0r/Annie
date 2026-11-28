import { extractText, getDocumentProxy } from "unpdf";
import { sanitiseExternalData } from "../core/sanitise.js";

export const MAX_PDF_BYTES = 2 * 1024 * 1024; // 2 MB cap
const MAX_PDF_PAGES = 50;

/**
 * Extracts text from a PDF buffer using MIT-licensed `unpdf` (zero native deps)
 * and runs it through Annie's Trap-Pack sanitiser before any agent processing.
 */
export async function extractSafePdfText(
  bytes: Uint8Array
): Promise<{ ok: true; text: string; totalPages: number; suspicions: string[] } | { ok: false; error: string }> {
  if (bytes.byteLength === 0 || bytes.byteLength > MAX_PDF_BYTES) {
    return { ok: false, error: "PDF must be between 1 byte and 2 MB" };
  }
  // Verify %PDF- header
  if (
    bytes.byteLength < 5 ||
    bytes[0] !== 0x25 ||
    bytes[1] !== 0x50 ||
    bytes[2] !== 0x44 ||
    bytes[3] !== 0x46 ||
    bytes[4] !== 0x2d
  ) {
    return { ok: false, error: "File does not start with a valid %PDF- header" };
  }

  let pdf: Awaited<ReturnType<typeof getDocumentProxy>> | null = null;
  try {
    pdf = await getDocumentProxy(bytes);
    if (pdf.numPages > MAX_PDF_PAGES) {
      return { ok: false, error: `PDF exceeds ${MAX_PDF_PAGES}-page limit (${pdf.numPages} pages)` };
    }
    const { text, totalPages } = await extractText(pdf, { mergePages: true });
    const raw = Array.isArray(text) ? text.join("\n") : String(text || "");
    const { clean, suspicions } = sanitiseExternalData(raw);
    if (!clean.trim()) {
      return {
        ok: false,
        error:
          suspicions.length > 0
            ? `PDF text was entirely quarantined as suspicious (${suspicions.join(", ")})`
            : "PDF contained no extractable text (scanned image PDFs are not supported yet)",
      };
    }
    return { ok: true, text: clean, totalPages, suspicions };
  } catch (err) {
    return { ok: false, error: `Could not parse PDF: ${err instanceof Error ? err.message : String(err)}` };
  } finally {
    if (pdf && "destroy" in pdf && typeof (pdf as { destroy?: () => Promise<void> }).destroy === "function") {
      await (pdf as { destroy: () => Promise<void> }).destroy().catch(() => {});
    }
  }
}
