import mongoose, { Schema } from "mongoose";

export interface IDocument {
  originalFilename: string;
  status: "processing" | "ready" | "failed";
  pageCount?: number;
  createdAt: Date;
}

const documentSchema = new Schema<IDocument>({
  originalFilename: {
    type: String,
    required: true,
    trim: true,
  },
  status: {
    type: String,
    enum: ["processing", "ready", "failed"],
    default: "processing",
    required: true,
  },
  pageCount: {
    type: Number,
    min: 1,
    validate: Number.isInteger,
  },
  createdAt: {
    type: Date,
    default: Date.now,
  },
});

const DocumentModel = mongoose.model("Document", documentSchema);

export default DocumentModel;
