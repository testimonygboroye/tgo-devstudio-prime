import { inflateRawSync, inflateSync } from "node:zlib";

const MAX_SOURCE_BYTES = 4 * 1024 * 1024;
const MAX_EXTRACTED_CHARS = 50000;

function decodeXml(value: string) {
  return value.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, "&").replace(/&#(x[0-9a-f]+|[0-9]+);/gi, (_, code: string) => {
    const n = code[0].toLowerCase() === "x" ? parseInt(code.slice(1), 16) : parseInt(code, 10);
    return Number.isFinite(n) && n >= 0 && n <= 0x10ffff ? String.fromCodePoint(n) : "";
  });
}
function xmlText(xml: string) {
  return decodeXml(xml.replace(/<w:tab\b[^>]*\/>|<a:tab\b[^>]*\/>/g, "\t").replace(/<\/w:p>|<\/a:p>|<\/a:tr>|<\/a:tc>|<\/row>/g, "\n").replace(/<[^>]+>/g, " ")).replace(/[ \t]+/g, " ").replace(/\n\s+/g, "\n").trim();
}
function zipEntries(buffer: Buffer) {
  const entries = new Map<string, Buffer>();
  let eocd = -1;
  for (let i = Math.max(0, buffer.length - 65557); i <= buffer.length - 22; i++) if (buffer.readUInt32LE(i) === 0x06054b50) eocd = i;
  if (eocd < 0) throw new Error("Office document archive directory is missing.");
  const count = buffer.readUInt16LE(eocd + 10);
  let offset = buffer.readUInt32LE(eocd + 16);
  let totalExpanded = 0;
  for (let i = 0; i < count && i < 500 && offset + 46 <= buffer.length; i++) {
    if (buffer.readUInt32LE(offset) !== 0x02014b50) break;
    const method = buffer.readUInt16LE(offset + 10);
    const compressedSize = buffer.readUInt32LE(offset + 20);
    const nameLength = buffer.readUInt16LE(offset + 28);
    const extraLength = buffer.readUInt16LE(offset + 30);
    const commentLength = buffer.readUInt16LE(offset + 32);
    const localOffset = buffer.readUInt32LE(offset + 42);
    const name = buffer.subarray(offset + 46, offset + 46 + nameLength).toString("utf8");
    if (localOffset + 30 <= buffer.length && buffer.readUInt32LE(localOffset) === 0x04034b50) {
      const localName = buffer.readUInt16LE(localOffset + 26);
      const localExtra = buffer.readUInt16LE(localOffset + 28);
      const start = localOffset + 30 + localName + localExtra;
      const compressed = buffer.subarray(start, start + compressedSize);
      try {
        const data = method === 0 ? compressed : method === 8 ? inflateRawSync(compressed, { maxOutputLength: 8 * 1024 * 1024 }) : null;
        if (data && totalExpanded + data.length <= 12 * 1024 * 1024) { entries.set(name, data); totalExpanded += data.length; }
      } catch { /* Ignore malformed or oversized individual parts. */ }
    }
    offset += 46 + nameLength + extraLength + commentLength;
  }
  return entries;
}
function extractOffice(buffer: Buffer, kind: "docx" | "xlsx" | "pptx") {
  const files = zipEntries(buffer);
  if (kind === "docx") {
    const xml = files.get("word/document.xml")?.toString("utf8") || "";
    return xmlText(xml);
  }
  if (kind === "pptx") {
    const slides = [...files.entries()].filter(([name]) => /^ppt\/slides\/slide\d+\.xml$/.test(name)).sort(([a], [b]) => a.localeCompare(b, undefined, { numeric: true }));
    return slides.map(([name, data]) => "SLIDE " + name.match(/slide(\d+)/)?.[1] + "\n" + xmlText(data.toString("utf8"))).join("\n\n");
  }
  const shared = files.get("xl/sharedStrings.xml")?.toString("utf8") || "";
  const sharedStrings = [...shared.matchAll(/<si\b[^>]*>([\s\S]*?)<\/si>/g)].map((m) => xmlText(m[1]));
  const sheets = [...files.entries()].filter(([name]) => /^xl\/worksheets\/sheet\d+\.xml$/.test(name)).sort(([a], [b]) => a.localeCompare(b, undefined, { numeric: true }));
  return sheets.map(([name, data]) => {
    const rows = [...data.toString("utf8").matchAll(/<row\b[^>]*>([\s\S]*?)<\/row>/g)];
    const values = rows.map((row) => [...row[1].matchAll(/<c\b([^>]*)>([\s\S]*?)<\/c>/g)].map((cell) => {
      const value = cell[2].match(/<v>([\s\S]*?)<\/v>/)?.[1] ?? cell[2].match(/<t[^>]*>([\s\S]*?)<\/t>/)?.[1] ?? "";
      return /t="s"/.test(cell[1]) ? (sharedStrings[Number(value)] || "") : decodeXml(value.replace(/<[^>]+>/g, ""));
    }).join("\t"));
    return "WORKSHEET " + name + "\n" + values.join("\n");
  }).join("\n\n");
}
function extractPdf(buffer: Buffer) {
  const source = buffer.toString("latin1");
  const chunks: string[] = [];
  const streamPattern = /stream\r?\n([\s\S]*?)\r?\nendstream/g;
  let match: RegExpExecArray | null;
  while ((match = streamPattern.exec(source)) && chunks.join("").length < MAX_EXTRACTED_CHARS) {
    const header = source.slice(Math.max(0, match.index - 500), match.index);
    let bytes = Buffer.from(match[1], "latin1");
    try {
      if (/\/FlateDecode/.test(header)) bytes = inflateSync(bytes, { maxOutputLength: 4 * 1024 * 1024 });
    } catch { continue; }
    const data = bytes.toString("latin1");
    const tokens = [...data.matchAll(/\(((?:\\.|[^\\)])*)\)\s*Tj|\[((?:[\s\S]*?))\]\s*TJ/g)];
    for (const token of tokens) {
      const raw = token[1] ?? token[2] ?? "";
      const parts = token[1] !== undefined ? [raw] : [...raw.matchAll(/\(((?:\\.|[^\\)])*)\)/g)].map((x) => x[1]);
      for (const part of parts) chunks.push(part.replace(/\\([()\\])/g, "$1").replace(/\\n/g, "\n").replace(/\\r/g, "\n").replace(/\\t/g, " "));
    }
  }
  return chunks.join(" ").replace(/\s+/g, " ").trim();
}
function legacyOfficeText(buffer: Buffer) {
  return buffer.toString("latin1").match(/[\x20-\x7e]{5,}/g)?.join(" ") || "";
}
export function extractDocumentText(buffer: Buffer, fileName: string, mimeType: string) {
  if (buffer.length > MAX_SOURCE_BYTES) throw new Error("Document extraction is limited to 4 MB per file.");
  const name = fileName.toLowerCase();
  const mime = mimeType.toLowerCase();
  let text = "";
  if (mime === "application/pdf" || name.endsWith(".pdf")) text = extractPdf(buffer);
  else if (name.endsWith(".docx") || mime.includes("wordprocessingml")) text = extractOffice(buffer, "docx");
  else if (name.endsWith(".xlsx") || mime.includes("spreadsheetml")) text = extractOffice(buffer, "xlsx");
  else if (name.endsWith(".pptx") || mime.includes("presentationml")) text = extractOffice(buffer, "pptx");
  else if (mime.startsWith("text/") || mime === "application/csv") text = buffer.toString("utf8");
  else if (/\.(doc|xls|ppt)$/.test(name)) text = legacyOfficeText(buffer);
  return text.replace(/\u0000/g, "").slice(0, MAX_EXTRACTED_CHARS);
}
export async function extractCloudinaryAttachmentText(attachments: Array<{ name: string; url: string; mimeType: string; size: number }>) {
  const supported = attachments.filter((item) => item.size > 0 && item.size <= MAX_SOURCE_BYTES && (/\.(pdf|docx?|xlsx?|pptx?|txt|csv)$/i.test(item.name) || item.mimeType.startsWith("text/") || item.mimeType === "application/pdf")).slice(0, 5);
  const extracted: string[] = [];
  for (const item of supported) {
    try {
      const url = new URL(item.url);
      if (url.protocol !== "https:" || url.hostname !== "res.cloudinary.com") continue;
      const response = await fetch(url, { redirect: "error", signal: AbortSignal.timeout(12000) });
      if (!response.ok) continue;
      const declared = Number(response.headers.get("content-length") || 0);
      if (declared > MAX_SOURCE_BYTES) continue;
      const buffer = Buffer.from(await response.arrayBuffer());
      if (buffer.length > MAX_SOURCE_BYTES) continue;
      const text = extractDocumentText(buffer, item.name, item.mimeType);
      if (text) extracted.push("ATTACHED DOCUMENT: " + item.name.slice(0, 180) + "\n" + text);
    } catch (error) {
      console.warn("[Communications] Document extraction failed:", item.name, error);
    }
  }
  return extracted.join("\n\n").slice(0, MAX_EXTRACTED_CHARS);
}
