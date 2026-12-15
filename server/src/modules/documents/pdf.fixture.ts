// Minimal ASCII-only PDFs keep parser tests reproducible without external files.
export function createTestPdf(pageTexts: string[]): Buffer {
  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "",
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
  ];
  const pageReferences: string[] = [];

  for (const [index, text] of pageTexts.entries()) {
    const pageId = 4 + index * 2;
    const contentId = pageId + 1;
    pageReferences.push(pageId + " 0 R");
    const escapedText = text.replace(/[\\()]/g, "\\$&");
    const stream = text
      ? "BT /F1 12 Tf 72 720 Td (" + escapedText + ") Tj ET"
      : "";

    objects.push(
      "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] " +
        "/Resources << /Font << /F1 3 0 R >> >> /Contents " +
        contentId +
        " 0 R >>",
      "<< /Length " +
        Buffer.byteLength(stream, "ascii") +
        " >>\nstream\n" +
        stream +
        "\nendstream",
    );
  }

  objects[1] =
    "<< /Type /Pages /Kids [" +
    pageReferences.join(" ") +
    "] /Count " +
    pageTexts.length +
    " >>";

  let pdf = "%PDF-1.7\n";
  const offsets: number[] = [];

  for (const [index, object] of objects.entries()) {
    offsets.push(Buffer.byteLength(pdf, "ascii"));
    pdf += index + 1 + " 0 obj\n" + object + "\nendobj\n";
  }

  const xrefOffset = Buffer.byteLength(pdf, "ascii");
  pdf += "xref\n0 " + (objects.length + 1) + "\n0000000000 65535 f \n";
  for (const offset of offsets) {
    pdf += String(offset).padStart(10, "0") + " 00000 n \n";
  }
  pdf +=
    "trailer\n<< /Size " +
    (objects.length + 1) +
    " /Root 1 0 R >>\nstartxref\n" +
    xrefOffset +
    "\n%%EOF\n";

  return Buffer.from(pdf, "ascii");
}
