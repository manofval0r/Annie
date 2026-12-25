import { extractText, getDocumentProxy } from "unpdf";
import { describe, expect, it } from "vitest";
import { docxText } from "../../src/tools/attachments.js";
import { askedDocument, makeDocx, makePdf } from "../../src/tools/documents.js";

const sample = "## Terms\n- Rent is ₦200,000 (yearly)\n\nPaid by **Friday**.\n";

describe("making documents", () => {
  it("knows a request to make one from a request to read one", () => {
    expect(askedDocument("make me a PDF of a cover letter")).toEqual({ format: "pdf", fromLast: false });
    expect(askedDocument("put that in a Word document")).toEqual({ format: "docx", fromLast: true });
    expect(askedDocument("export this as pdf")).toEqual({ format: "pdf", fromLast: true });
    for (const t of ["summarize this pdf", "what is a pdf", "send my word to Ada", "read the word document"]) expect(askedDocument(t)).toBeNull();
  });

  it("writes a PDF a reader can open, over several pages", async () => {
    const pdf = await getDocumentProxy(makePdf("Lease", sample + "A line of text.\n".repeat(80)));
    expect(pdf.numPages).toBeGreaterThan(1);
    const { text } = await extractText(pdf, { mergePages: true });
    expect(text).toContain("Rent is NGN 200,000 (yearly)");
    expect(text).toContain("Paid by Friday.");
  });

  it("writes a Word file that reads back", async () => {
    expect(await docxText(makeDocx("Lease", sample))).toBe("Lease\nTerms\n• Rent is ₦200,000 (yearly)\nPaid by Friday.");
  });
});
