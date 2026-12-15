import type { ExtractedPdfPage } from "./pdf-extraction.types.js";
import type { Types } from "mongoose";
import DocumentPageModel from "./document-page.model.js";

export async function saveDocumentPages(
  documentId: Types.ObjectId,
  pages: ExtractedPdfPage[],
) {
  if (pages.length === 0) {
    throw new Error("Cannot save an empty page collection.");
  }

  await DocumentPageModel.init();

  const records = pages.map((page) => ({
    documentId,
    pageNumber: page.pageNumber,
    text: page.text,
  }));

  return await DocumentPageModel.insertMany(records, { ordered: true });
}
