export class UploadCapacityError extends Error {
  constructor() {
    super("Upload capacity exhausted.");
    this.name = "UploadCapacityError";
  }
}
