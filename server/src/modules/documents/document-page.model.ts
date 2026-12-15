import mongoose, { Schema, Types } from "mongoose";

export interface IDocumentPage {
  documentId: Types.ObjectId;
  pageNumber: number;
  text: string;
}

const documentPageSchema = new Schema<IDocumentPage>(
  {
    documentId: {
      type: Schema.Types.ObjectId,
      required: true,
      ref: "Document",
    },
    pageNumber: {
      type: Number,
      required: true,
      min: 1,
      validate: Number.isInteger,
    },
    text: {
      type: String,
      default: "",
    },
  },
  {
    collection: "document_pages",
  },
);

documentPageSchema.index({ documentId: 1, pageNumber: 1 }, { unique: true });

const DocumentPageModel = mongoose.model("DocumentPage", documentPageSchema);
export default DocumentPageModel;
