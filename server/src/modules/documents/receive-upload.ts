import type { Request, Response } from "express";
import { uploadSingle } from "./upload.middleware.js";

export function receiveUpload(req: Request, res: Response): Promise<void> {
  // Wrap uploadSingle's callback in a promise.
  return new Promise<void>((resolve, reject) => {
    uploadSingle(req, res, (error: unknown) => {
      if (error) {
        reject(error);
        return;
      }

      resolve();
    });
  });
}
