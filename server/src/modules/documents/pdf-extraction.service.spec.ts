import { describe, expect, it } from "vitest";
import { extractPdfText, MAX_PDF_PAGES } from "./pdf-extraction.service.js";

import { createTestPdf } from "./pdf.fixture.js";

describe("extractPdfText", () => {
  it("preserves physical page numbers and empty pages", async () => {
    const result = await extractPdfText(
      createTestPdf(["First page", "", "Third page"]),
    );

    expect(result).toEqual({
      pageCount: 3,
      pages: [
        { pageNumber: 1, text: "First page" },
        { pageNumber: 2, text: "" },
        { pageNumber: 3, text: "Third page" },
      ],
    });
  });

  it("does not modify or detach the caller's upload buffer", async () => {
    const buffer = createTestPdf(["Document text"]);
    const original = Buffer.from(buffer);

    await extractPdfText(buffer);

    expect(buffer.equals(original)).toBe(true);
    expect(buffer.length).toBe(original.length);
  });

  it("rejects documents without extractable text on any page", async () => {
    await expect(extractPdfText(createTestPdf(["", ""]))).rejects.toMatchObject(
      {
        code: "PDF_TEXT_UNAVAILABLE",
      },
    );
  });

  it("rejects documents above the page limit", async () => {
    await expect(
      extractPdfText(createTestPdf(Array<string>(MAX_PDF_PAGES + 1).fill(""))),
    ).rejects.toMatchObject({
      code: "PDF_PAGE_LIMIT_EXCEEDED",
    });
  });

  it("reports INVALID_PDF when PDF.js cannot read the document", async () => {
    const buffer = Buffer.from("%PDF-1.7\nbroken PDF structure");

    await expect(extractPdfText(buffer)).rejects.toMatchObject({
      name: "DocumentValidationError",
      code: "INVALID_PDF",
    });
  });
});
