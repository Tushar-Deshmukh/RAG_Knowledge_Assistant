import { Router } from "express";
import { uploadDocument } from "./document.controller.js";
import { receiveUpload } from "./receive-upload.js";
import { createCapacityLimitedUpload } from "./upload-capacity.middleware.js";

export const documentRouter = Router();

const MAX_CONCURRENT_UPLOADS = 2;

documentRouter.post(
  "/",
  createCapacityLimitedUpload(MAX_CONCURRENT_UPLOADS, async (req, res) => {
    await receiveUpload(req, res);
    await uploadDocument(req, res);
  }),
);