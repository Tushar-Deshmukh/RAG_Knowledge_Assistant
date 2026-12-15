import mongoose from "mongoose";

export async function connectDatabase(
  uri: string,
  dbName: string,
): Promise<void> {
  await mongoose.connect(uri, {
    dbName,
    bufferCommands: false,
  });
}

export async function disconnectDatabase(): Promise<void> {
  await mongoose.disconnect();
}
