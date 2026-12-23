import { extractDocumentText } from "@/lib/messaging/attachmentText";

function storedZip(files: Record<string, string>) {
  const locals: Buffer[] = [];
  const centrals: Buffer[] = [];
  let offset = 0;
  for (const [name, value] of Object.entries(files)) {
    const filename = Buffer.from(name);
    const data = Buffer.from(value);
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(0, 6);
    local.writeUInt16LE(0, 8);
    local.writeUInt32LE(0, 14);
    local.writeUInt32LE(data.length, 18);
    local.writeUInt32LE(data.length, 22);
    local.writeUInt16LE(filename.length, 26);
    local.writeUInt16LE(0, 28);
    locals.push(local, filename, data);
    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE(20, 4);
    central.writeUInt16LE(20, 6);
    central.writeUInt16LE(0, 8);
    central.writeUInt16LE(0, 10);
    central.writeUInt32LE(0, 16);
    central.writeUInt32LE(data.length, 20);
    central.writeUInt32LE(data.length, 24);
    central.writeUInt16LE(filename.length, 28);
    central.writeUInt16LE(0, 30);
    central.writeUInt16LE(0, 32);
    central.writeUInt32LE(0, 38);
    central.writeUInt32LE(offset, 42);
    centrals.push(central, filename);
    offset += local.length + filename.length + data.length;
  }
  const centralBytes = Buffer.concat(centrals);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(Object.keys(files).length, 8);
  end.writeUInt16LE(Object.keys(files).length, 10);
  end.writeUInt32LE(centralBytes.length, 12);
  end.writeUInt32LE(offset, 16);
  return Buffer.concat([...locals, centralBytes, end]);
}

describe("messaging document text extraction", () => {
  it("extracts text from a basic PDF text stream", () => {
    const pdf = Buffer.from("%PDF-1.4\n1 0 obj\n<< /Length 40 >>\nstream\nBT (TGO document text) Tj ET\nendstream\nendobj\n%%EOF", "latin1");
    expect(extractDocumentText(pdf, "brief.pdf", "application/pdf")).toContain("TGO document text");
  });

  it("extracts DOCX document paragraphs", () => {
    const docx = storedZip({ "word/document.xml": "<w:document><w:body><w:p><w:r><w:t>Project brief</w:t></w:r></w:p></w:body></w:document>" });
    expect(extractDocumentText(docx, "brief.docx", "application/vnd.openxmlformats-officedocument.wordprocessingml.document")).toContain("Project brief");
  });

  it("extracts XLSX shared-string cell values", () => {
    const xlsx = storedZip({
      "xl/sharedStrings.xml": "<sst><si><t>Revenue</t></si><si><t>NGN 500</t></si></sst>",
      "xl/worksheets/sheet1.xml": '<worksheet><sheetData><row><c t="s"><v>0</v></c><c t="s"><v>1</v></c></row></sheetData></worksheet>',
    });
    const text = extractDocumentText(xlsx, "report.xlsx", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
    expect(text).toContain("Revenue");
    expect(text).toContain("NGN 500");
  });

  it("extracts PPTX slide text", () => {
    const pptx = storedZip({ "ppt/slides/slide1.xml": "<p:sld><p:sp><p:txBody><a:p><a:r><a:t>Launch plan</a:t></a:r></a:p></p:txBody></p:sp></p:sld>" });
    expect(extractDocumentText(pptx, "deck.pptx", "application/vnd.openxmlformats-officedocument.presentationml.presentation")).toContain("Launch plan");
  });

  it("rejects oversized source files", () => {
    expect(() => extractDocumentText(Buffer.alloc(4 * 1024 * 1024 + 1), "large.pdf", "application/pdf")).toThrow("4 MB");
  });

  it("extracts plain text and respects the output limit", () => {
    expect(extractDocumentText(Buffer.from("hello TGO"), "notes.txt", "text/plain")).toContain("hello TGO");
    expect(extractDocumentText(Buffer.from("x".repeat(60000)), "notes.txt", "text/plain")).toHaveLength(50000);
  });
});
