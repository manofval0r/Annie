import { deflateRawSync } from "node:zlib";
import { describe, expect, it } from "vitest";
import { docxText, prepareAttachments } from "../../src/tools/attachments.js";

/** A one-file zip, the shape Word writes. */
function zip(name: string, content: string) {
  const body = Buffer.from(content);
  const packed = deflateRawSync(body);
  const local = Buffer.alloc(30);
  local.writeUInt32LE(0x04034b50, 0);
  local.writeUInt16LE(8, 8);
  local.writeUInt32LE(packed.length, 18);
  local.writeUInt32LE(body.length, 22);
  local.writeUInt16LE(name.length, 26);
  const central = Buffer.alloc(46);
  central.writeUInt32LE(0x02014b50, 0);
  central.writeUInt16LE(8, 10);
  central.writeUInt32LE(packed.length, 20);
  central.writeUInt32LE(body.length, 24);
  central.writeUInt16LE(name.length, 28);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(1, 10);
  end.writeUInt32LE(46 + name.length, 12);
  end.writeUInt32LE(30 + name.length + packed.length, 16);
  return new Uint8Array(Buffer.concat([local, Buffer.from(name), packed, central, Buffer.from(name), end]));
}

const deps = { describeImage: async () => "", extractPdf: async () => ({ ok: false as const, error: "no" }) };

describe("Word files", () => {
  it("reads the words, a line to a paragraph", async () => {
    const file = zip("word/document.xml", "<w:document><w:p><w:r><w:t>Rent is due</w:t></w:r></w:p><w:p><w:t>Friday &amp; not later</w:t></w:p></w:document>");
    expect(await docxText(file)).toBe("Rent is due\nFriday & not later");
    const out = await prepareAttachments([{ name: "lease.docx", bytes: file }], deps);
    expect(out.promptBlock).toContain("Rent is due");
  });

  it("refuses one that unpacks far too large, or is not a Word file", async () => {
    expect(await docxText(zip("word/document.xml", "a".repeat(5 * 1024 * 1024)))).toBeNull();
    expect(await docxText(zip("other.xml", "<a/>"))).toBeNull();
    const out = await prepareAttachments([{ name: "x.docx", bytes: new Uint8Array([0x50, 0x4b, 3, 4, 0]) }], deps);
    expect(out.errors.join()).toContain("could not read");
  });
});
