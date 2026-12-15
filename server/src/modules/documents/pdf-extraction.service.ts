import {
  getDocument,
  InvalidPDFException,
  PasswordException,
} from "pdfjs-dist/legacy/build/pdf.mjs";
import DocumentValidationError from "./document-validation.error.js";
import type { ExtractedPdf, ExtractedPdfPage } from "./pdf-extraction.types.js";

export const MAX_PDF_PAGES = 100;

export async function extractPdfText(buffer: Buffer): Promise<ExtractedPdf> {
  const loadingTask = getDocument({ data: new Uint8Array(buffer) });

  try {
    const pdf = await loadingTask.promise;

    if (pdf.numPages > MAX_PDF_PAGES) {
      throw new DocumentValidationError("PDF_PAGE_LIMIT_EXCEEDED");
    }

    const pages: ExtractedPdfPage[] = [];

    for (let pageNumber = 1; pageNumber <= pdf.numPages; pageNumber++) {
      const page = await pdf.getPage(pageNumber);
      const content = await page.getTextContent();
      const fragments: string[] = [];

      for (const item of content.items) {
        if ("str" in item) {
          fragments.push(item.str);
          fragments.push(item.hasEOL ? "\n" : " ");
        }
      }

      pages.push({ pageNumber, text: fragments.join("").trim() });
    }

    if (!pages.some((page) => page.text.trim().length > 0)) {
      throw new DocumentValidationError("PDF_TEXT_UNAVAILABLE");
    }

    return { pageCount: pdf.numPages, pages };
  } catch (error: unknown) {
    if (error instanceof DocumentValidationError) {
      throw error;
    }

    if (
      error instanceof InvalidPDFException ||
      error instanceof PasswordException
    ) {
      throw new DocumentValidationError("INVALID_PDF");
    }

    throw error;
  } finally {
    await loadingTask.destroy();
  }
}
