import type { Request, RequestHandler, Response } from "express";
import { createUploadCapacity } from "./upload-capacity.js";
import { UploadCapacityError } from "./upload-capacity.error.js";

type UploadWork = (req: Request, res: Response) => Promise<void>;

export function createCapacityLimitedUpload(
  limit: number,
  work: UploadWork,
): RequestHandler {
  const capacity = createUploadCapacity(limit);

  return async (req, res, next) => {
    // Implement admission and cleanup here.
    const release = capacity.tryAcquire();

    if (!release) {
      next(new UploadCapacityError());
      return;
    }

    try {
      await work(req, res);
    } catch (error) {
      next(error);
    } finally {
      release();
    }
  };
}
