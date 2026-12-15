import multer from "multer";

export const MAX_UPLOAD_BYTES = 10 * 1024 * 1024; //10 MiB

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: MAX_UPLOAD_BYTES,
    files: 1,
    fields: 0,
  },
});

export const uploadSingle = upload.single("file");
