import mongoose from "mongoose";
import { afterEach, describe, expect, it, vi } from "vitest";
import { connectDatabase, disconnectDatabase } from "./database.js";

afterEach(() => {
  vi.restoreAllMocks();
});

describe("connectDatabase", () => {
  it("passes explicit connection options and waits for connection completion", async () => {
    let finishConnection!: () => void;
    const connection = new Promise<typeof mongoose>((resolve) => {
      finishConnection = () => resolve(mongoose);
    });
    const connectSpy = vi
      .spyOn(mongoose, "connect")
      .mockReturnValue(connection);
    let settled = false;
    const task = connectDatabase(
      "mongodb://example.invalid:27017",
      "rag_test",
    ).then(() => {
      settled = true;
    });

    try {
      await Promise.resolve();
      expect(connectSpy).toHaveBeenCalledTimes(1);
      expect(connectSpy).toHaveBeenCalledWith(
        "mongodb://example.invalid:27017",
        {
          dbName: "rag_test",
          bufferCommands: false,
        },
      );
      expect(settled).toBe(false);
    } finally {
      finishConnection();
      await task;
    }

    expect(settled).toBe(true);
  });

  it("propagates the original connection failure", async () => {
    const failure = new Error("TEST_CONNECTION_FAILURE");
    vi.spyOn(mongoose, "connect").mockRejectedValue(failure);

    await expect(
      connectDatabase("mongodb://example.invalid:27017", "rag_test"),
    ).rejects.toBe(failure);
  });
});

describe("disconnectDatabase", () => {
  it("waits for the shared connection to finish disconnecting", async () => {
    let finishDisconnect!: () => void;
    const disconnected = new Promise<void>((resolve) => {
      finishDisconnect = resolve;
    });
    const disconnectSpy = vi
      .spyOn(mongoose, "disconnect")
      .mockReturnValue(disconnected);
    let settled = false;
    const task = disconnectDatabase().then(() => {
      settled = true;
    });

    try {
      await Promise.resolve();
      expect(disconnectSpy).toHaveBeenCalledTimes(1);
      expect(disconnectSpy).toHaveBeenCalledWith();
      expect(settled).toBe(false);
    } finally {
      finishDisconnect();
      await task;
    }

    expect(settled).toBe(true);
  });

  it("propagates the original disconnection failure", async () => {
    const failure = new Error("TEST_DISCONNECT_FAILURE");
    vi.spyOn(mongoose, "disconnect").mockRejectedValue(failure);

    await expect(disconnectDatabase()).rejects.toBe(failure);
  });
});
