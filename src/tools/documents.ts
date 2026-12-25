import pptxModule from "pptxgenjs";

// The package's types describe a CommonJS default export, which this module setting does not see as a class.
type Deck = {
  layout: string;
  addSlide(): { addText(text: unknown, options: Record<string, unknown>): void };
  write(options: { outputType: "uint8array" }): Promise<unknown>;
};
const PptxGenJS = pptxModule as unknown as new () => Deck;
import { randomBytes } from "node:crypto";
import { Buffer } from "node:buffer";
import { ensurePlanTables } from "../core/plans.js";

/**
 * PDF and Word files Annie writes. Both are made by hand from simple text (headings, bullets,
 * paragraphs), so they need no library. Files are kept a week, at a link nobody can guess.
 * shortcut: the PDF uses the built-in Helvetica, so scripts outside Latin show as "?"; embed a font
 * if people ask for them. Word files have no such limit.
 */
export type DocFormat = "pdf" | "docx" | "pptx";
type Db = Parameters<typeof ensurePlanTables>[0];
type Block = { kind: "h" | "li" | "p"; text: string };

export const MIME: Record<DocFormat, string> = {
  pdf: "application/pdf",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
};

/** A request to make a document, not to read one. `fromLast` means "put that into a file". */
export function askedDocument(text: string): { format: DocFormat; fromLast: boolean } | null {
  const t = text.trim();
  const m = t.match(/\b(pdf|docx|word (?:document|doc|file)|word|pptx|powerpoint|slide ?deck|slides)\b/i);
  if (!m || /^(?:summari[sz]e|read|open|explain|what|how|why|can you read)\b/i.test(t)) return null;
  const word = m[1].toLowerCase();
  const makes = /\b(?:make|create|write|generate|draft|prepare|produce|export|turn|convert|save|put)\b|\b(?:give|send) me\b/i.test(t);
  // "word" alone only counts as the file type in "as Word" or "in Word".
  if (!makes || (word === "word" && !/\b(?:as|in|into|to)\s+word\b/i.test(t))) return null;
  return {
    format: word === "pdf" ? "pdf" : /pptx|powerpoint|slide/.test(word) ? "pptx" : "docx",
    // Only a short "put that in a PDF" points at the last answer. A long request carries its own content.
    fromLast: t.split(/\s+/).length <= 10 && /\b(?:that|this|it|your (?:last )?(?:answer|reply))\b(?!\s+(?:is|about)\b)/i.test(t) && /\b(?:as|into|in|to)\b/i.test(t),
  };
}

export function blocks(markdown: string): Block[] {
  const out: Block[] = [];
  for (const raw of markdown.replace(/\r/g, "").split("\n")) {
    let line = raw.trim();
    if (!line || /^(?:```|---+|\|?[-: |]+\|?$)/.test(line)) continue;
    let kind: Block["kind"] = "p";
    if (/^#{1,6}\s+/.test(line)) [kind, line] = ["h", line.replace(/^#{1,6}\s+/, "")];
    else if (/^(?:[-*•]|\d+[.)])\s+/.test(line)) [kind, line] = ["li", line.replace(/^(?:[-*•])\s+/, "")];
    else if (/^\*\*[^*]+\*\*:?$/.test(line)) kind = "h";
    line = line.replace(/\[([^\]]+)\]\((https?:[^)]+)\)/g, "$1 ($2)").replace(/\*\*|__|`/g, "").replace(/(^|\s)\*(\S[^*]*)\*/g, "$1$2");
    out.push({ kind, text: line });
  }
  return out;
}

// ---- PDF ----

const WIN_ANSI: Record<string, number> = { "€": 0x80, "…": 0x85, "‘": 0x91, "’": 0x92, "“": 0x93, "”": 0x94, "•": 0x95, "–": 0x96, "—": 0x97 };

/** Text as a PDF string in the font's own byte encoding. */
function pdfString(text: string): string {
  let out = "";
  for (const ch of text.replace(/₦/g, "NGN ").replace(/\t/g, " ")) {
    const code = WIN_ANSI[ch] ?? ch.codePointAt(0)!;
    const byte = code < 32 || code > 255 ? 63 : code;
    out += byte === 40 || byte === 41 || byte === 92 ? `\\${String.fromCharCode(byte)}` : String.fromCharCode(byte);
  }
  return `(${out})`;
}

function wrap(text: string, max: number): string[] {
  const lines: string[] = [];
  let line = "";
  for (let word of text.split(/\s+/)) {
    while (word.length > max) {
      if (line) lines.push(line);
      lines.push(word.slice(0, max));
      word = word.slice(max);
      line = "";
    }
    if (line && line.length + word.length + 1 > max) {
      lines.push(line);
      line = word;
    } else line = line ? `${line} ${word}` : word;
  }
  if (line) lines.push(line);
  return lines;
}

export function makePdf(title: string, markdown: string): Uint8Array {
  const WIDTH = 595, HEIGHT = 842, MARGIN = 56; // A4, in points
  const pages: string[][] = [[]];
  let y = HEIGHT - MARGIN;
  const write = (text: string, size: number, bold: boolean, indent: number, gap: number) => {
    // Average Helvetica letter is about half its size wide; a little under, so lines never run off.
    const max = Math.floor((WIDTH - 2 * MARGIN - indent) / (size * (bold ? 0.58 : 0.52)));
    y -= gap;
    for (const line of wrap(text, max)) {
      if (y - size < MARGIN) {
        pages.push([]);
        y = HEIGHT - MARGIN;
      }
      y -= size * 1.35;
      pages[pages.length - 1].push(`BT /${bold ? "B" : "R"} ${size} Tf ${MARGIN + indent} ${y.toFixed(1)} Td ${pdfString(line)} Tj ET`);
    }
  };
  write(title, 20, true, 0, 0);
  for (const b of blocks(markdown)) {
    if (b.kind === "h") write(b.text, 14, true, 0, 14);
    else if (b.kind === "li") write(/^\d/.test(b.text) ? b.text : `• ${b.text}`, 11, false, 14, 3);
    else write(b.text, 11, false, 0, 8);
  }

  // Objects: 1 catalog, 2 page tree, 3 and 4 fonts, then a page and its content for each page.
  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    `<< /Type /Pages /Count ${pages.length} /Kids [${pages.map((_, i) => `${5 + i * 2} 0 R`).join(" ")}] >>`,
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>",
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>",
  ];
  pages.forEach((lines, i) => {
    const stream = lines.join("\n");
    objects.push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${WIDTH} ${HEIGHT}] /Resources << /Font << /R 3 0 R /B 4 0 R >> >> /Contents ${6 + i * 2} 0 R >>`);
    objects.push(`<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`);
  });
  let pdf = "%PDF-1.4\n";
  const offsets = objects.map((body, i) => {
    const at = pdf.length;
    pdf += `${i + 1} 0 obj\n${body}\nendobj\n`;
    return at;
  });
  const xref = pdf.length;
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${offsets.map((o) => `${String(o).padStart(10, "0")} 00000 n \n`).join("")}trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`;
  return new Uint8Array(Buffer.from(pdf, "latin1"));
}

// ---- Word ----

const CRC = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
const crc32 = (data: Uint8Array) => (data.reduce((c, b) => CRC[(c ^ b) & 255] ^ (c >>> 8), 0xffffffff) ^ 0xffffffff) >>> 0;

/** A zip with its files stored as they are. */
function zip(files: Array<[string, string]>): Uint8Array {
  const parts: Buffer[] = [];
  const central: Buffer[] = [];
  let offset = 0;
  for (const [name, content] of files) {
    const data = Buffer.from(content, "utf8");
    const header = Buffer.alloc(30);
    header.writeUInt32LE(0x04034b50, 0);
    header.writeUInt16LE(20, 4);
    header.writeUInt32LE(crc32(data), 14);
    header.writeUInt32LE(data.length, 18);
    header.writeUInt32LE(data.length, 22);
    header.writeUInt16LE(name.length, 26);
    const entry = Buffer.alloc(46);
    entry.writeUInt32LE(0x02014b50, 0);
    entry.writeUInt16LE(20, 4);
    header.copy(entry, 6, 4, 30);
    entry.writeUInt32LE(offset, 42);
    parts.push(header, Buffer.from(name), data);
    central.push(entry, Buffer.from(name));
    offset += 30 + name.length + data.length;
  }
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(files.length, 8);
  end.writeUInt16LE(files.length, 10);
  end.writeUInt32LE(central.reduce((n, b) => n + b.length, 0), 12);
  end.writeUInt32LE(offset, 16);
  return new Uint8Array(Buffer.concat([...parts, ...central, end]));
}

const xml = (s: string) =>
  s.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

export function makeDocx(title: string, markdown: string): Uint8Array {
  const para = (text: string, size: number, bold: boolean, indent = 0) =>
    `<w:p><w:pPr><w:spacing w:after="120"/>${indent ? `<w:ind w:left="${indent}"/>` : ""}</w:pPr><w:r><w:rPr>${bold ? "<w:b/>" : ""}<w:sz w:val="${size * 2}"/></w:rPr><w:t xml:space="preserve">${xml(text)}</w:t></w:r></w:p>`;
  const body = [para(title, 20, true), ...blocks(markdown).map((b) => (b.kind === "h" ? para(b.text, 14, true) : b.kind === "li" ? para(/^\d/.test(b.text) ? b.text : `• ${b.text}`, 11, false, 360) : para(b.text, 11, false)))];
  const head = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
  return zip([
    ["[Content_Types].xml", `${head}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>`],
    ["_rels/.rels", `${head}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>`],
    ["word/document.xml", `${head}<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>${body.join("")}</w:body></w:document>`],
  ]);
}

// ---- keeping them ----

const WEEK_MS = 7 * 24 * 3600_000;

export async function saveDocument(db: Db, userId: string, name: string, format: DocFormat, data: Uint8Array, now = new Date()): Promise<string> {
  await ensurePlanTables(db);
  await db.prepare("DELETE FROM documents WHERE created_at < ?").bind(new Date(now.getTime() - WEEK_MS).toISOString()).run();
  const id = randomBytes(16).toString("hex");
  await db
    .prepare("INSERT INTO documents (id, user_id, name, format, data, created_at) VALUES (?, ?, ?, ?, ?, ?)")
    .bind(id, userId, name, format, Buffer.from(data).toString("base64"), now.toISOString())
    .run();
  return id;
}

export async function readDocument(db: Db, id: string, now = new Date()): Promise<{ name: string; format: DocFormat; data: Uint8Array<ArrayBuffer> } | null> {
  await ensurePlanTables(db);
  const row = await db
    .prepare("SELECT name, format, data FROM documents WHERE id = ? AND created_at >= ?")
    .bind(id, new Date(now.getTime() - WEEK_MS).toISOString())
    .first<{ name: string; format: DocFormat; data: string }>();
  return row ? { name: row.name, format: row.format, data: new Uint8Array(Buffer.from(row.data, "base64")) } : null;
}

/** A title slide, then one slide per heading. A long section runs on to another slide. */
export function slidePages(markdown: string, perSlide = 7): Array<{ heading: string; lines: string[] }> {
  const pages: Array<{ heading: string; lines: string[] }> = [];
  let heading = "";
  for (const b of blocks(markdown)) {
    if (b.kind === "h") {
      heading = b.text;
      pages.push({ heading, lines: [] });
      continue;
    }
    let page = pages.at(-1);
    if (!page || page.lines.length >= perSlide) pages.push((page = { heading, lines: [] }));
    page.lines.push(b.text);
  }
  return pages.filter((p) => p.lines.length || p.heading).slice(0, 30);
}

export async function makePptx(title: string, markdown: string): Promise<Uint8Array> {
  const deck = new PptxGenJS();
  deck.layout = "LAYOUT_WIDE";
  deck.addSlide().addText(title, { x: 0.8, y: 2.6, w: 11.7, h: 2, fontSize: 40, bold: true, align: "center" });
  for (const page of slidePages(markdown)) {
    const slide = deck.addSlide();
    slide.addText(page.heading || title, { x: 0.6, y: 0.4, w: 12.1, h: 1, fontSize: 28, bold: true });
    if (page.lines.length) {
      slide.addText(page.lines.map((text) => ({ text, options: { bullet: true, breakLine: true } })), { x: 0.6, y: 1.6, w: 12.1, h: 5.4, fontSize: 18, valign: "top", fit: "shrink" });
    }
  }
  return (await deck.write({ outputType: "uint8array" })) as Uint8Array;
}

export const makeDocument = async (format: DocFormat, title: string, markdown: string): Promise<Uint8Array> =>
  format === "pptx" ? makePptx(title, markdown) : format === "pdf" ? makePdf(title, markdown) : makeDocx(title, markdown);

export const KIND: Record<DocFormat, string> = { pdf: "PDF", docx: "Word document", pptx: "slide deck" };
