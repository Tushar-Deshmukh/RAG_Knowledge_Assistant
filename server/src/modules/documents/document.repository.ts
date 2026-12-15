import { Types } from "mongoose";
import DocumentModel from "./document.model.js";

export async function createProcessingDocument(originalFilename: string) {
  const document = await DocumentModel.create({
    originalFilename,
    status: "processing",
  });

  return document;
}

export async function saveDocumentPageCount(
  documentId: Types.ObjectId,
  pageCount: number,
) {
  const updateResult = await DocumentModel.updateOne(
    {
      _id: documentId,
      status: "processing",
    },
    {
      $set: { pageCount },
    },
    {
      runValidators: true,
    },
  );

  return updateResult;
}

export async function markDocumentFailed(documentId: Types.ObjectId) {
  const updateResult = await DocumentModel.updateOne(
    {
      _id: documentId,
      status: "processing",
    },
    {
      $set: {
        status: "failed",
      },
    },
    {
      runValidators: true,
    },
  );

  return updateResult;
}
