import type { Request, Response } from "express";
import { processPdfUpload } from "./document.service.js";

export async function uploadDocument(
  req: Request,
  res: Response,
): Promise<void> {
  const result = await processPdfUpload(req.file);

  res.status(200).json({
    data: result,
  });
}
