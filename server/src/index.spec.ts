import { createServer, type Server } from "node:http";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  parseEnv: vi.fn(),
  connectDatabase: vi.fn(),
  disconnectDatabase: vi.fn(),
  createHttpServer: vi.fn(),
  info: vi.fn(),
  error: vi.fn(),
}));

vi.mock("./config/env.js", () => ({ parseEnv: mocks.parseEnv }));
vi.mock("./config/database.js", () => ({
  connectDatabase: mocks.connectDatabase,
  disconnectDatabase: mocks.disconnectDatabase,
}));
vi.mock("./server.js", () => ({ createHttpServer: mocks.createHttpServer }));
vi.mock("./common/logging/logger.js", () => ({
  logger: { info: mocks.info, error: mocks.error },
}));

const config = {
  PORT: 0, // Ephemeral test port; environment validation is tested separately.
  MONGODB_URI: "mongodb://example.invalid:27017",
  MONGODB_DB_NAME: "rag_test",
};
let server: Server;
let previousExitCode: typeof process.exitCode;

beforeEach(() => {
  vi.resetModules();
  vi.resetAllMocks();
  previousExitCode = process.exitCode;
  server = createServer();
  mocks.parseEnv.mockReturnValue(config);
  mocks.connectDatabase.mockResolvedValue(undefined);
  mocks.disconnectDatabase.mockResolvedValue(undefined);
  mocks.createHttpServer.mockReturnValue(server);
});

afterEach(async () => {
  try {
    if (server.listening) {
      await new Promise<void>((resolve, reject) => {
        server.close((error) => (error ? reject(error) : resolve()));
      });
    }
  } finally {
    process.exitCode = previousExitCode;
    vi.restoreAllMocks();
  }
});

describe("server startup", () => {
  it("waits for the database before creating and listening on the HTTP server", async () => {
    let finishConnection!: () => void;
    let signalStarted!: () => void;
    const started = new Promise<void>((resolve) => {
      signalStarted = resolve;
    });
    const connection = new Promise<void>((resolve) => {
      finishConnection = resolve;
    });
    mocks.connectDatabase.mockImplementation(() => {
      signalStarted();
      return connection;
    });
    const startup = import("./index.js");

    try {
      await started;
      expect(mocks.connectDatabase).toHaveBeenCalledWith(
        config.MONGODB_URI,
        config.MONGODB_DB_NAME,
      );
      expect(mocks.createHttpServer).not.toHaveBeenCalled();
      expect(server.listening).toBe(false);
      expect(mocks.info).not.toHaveBeenCalled();
    } finally {
      finishConnection();
      await startup;
    }

    expect(server.listening).toBe(true);
    expect(mocks.createHttpServer).toHaveBeenCalledTimes(1);
    expect(mocks.info).toHaveBeenCalledExactlyOnceWith(
      { event: "server_started", port: config.PORT },
      "Server listening",
    );
    expect(mocks.disconnectDatabase).not.toHaveBeenCalled();
    expect(mocks.error).not.toHaveBeenCalled();
  });

  it("does not connect or listen when configuration validation fails", async () => {
    mocks.parseEnv.mockImplementation(() => {
      throw new Error("TEST_PRIVATE_CONFIG");
    });

    await import("./index.js");

    expect(mocks.connectDatabase).not.toHaveBeenCalled();
    expect(mocks.createHttpServer).not.toHaveBeenCalled();
    expect(mocks.disconnectDatabase).toHaveBeenCalledTimes(1);
    expect(mocks.info).not.toHaveBeenCalled();
    expect(mocks.error).toHaveBeenCalledExactlyOnceWith(
      { event: "startup_failed" },
      "Server startup failed",
    );
    expect(process.exitCode).toBe(1);
  });

  it("cleans up without listening or exposing a database connection error", async () => {
    mocks.connectDatabase.mockRejectedValue(
      new Error("TEST_PRIVATE_DB_CREDENTIALS"),
    );

    await import("./index.js");

    expect(mocks.createHttpServer).not.toHaveBeenCalled();
    expect(mocks.disconnectDatabase).toHaveBeenCalledTimes(1);
    expect(mocks.info).not.toHaveBeenCalled();
    expect(mocks.error).toHaveBeenCalledExactlyOnceWith(
      { event: "startup_failed" },
      "Server startup failed",
    );
    expect(process.exitCode).toBe(1);
  });

  it("handles a listen error and disconnects the database", async () => {
    vi.spyOn(server, "listen").mockImplementation(() => {
      queueMicrotask(() =>
        server.emit("error", new Error("TEST_PRIVATE_BIND_FAILURE")),
      );
      return server;
    });

    await import("./index.js");

    expect(mocks.connectDatabase).toHaveBeenCalledTimes(1);
    expect(mocks.disconnectDatabase).toHaveBeenCalledTimes(1);
    expect(mocks.info).not.toHaveBeenCalled();
    expect(mocks.error).toHaveBeenCalledExactlyOnceWith(
      { event: "startup_failed" },
      "Server startup failed",
    );
    expect(process.exitCode).toBe(1);
  });

  it("safely reports failure of database cleanup", async () => {
    mocks.connectDatabase.mockRejectedValue(
      new Error("TEST_PRIVATE_CONNECT_FAILURE"),
    );
    mocks.disconnectDatabase.mockRejectedValue(
      new Error("TEST_PRIVATE_CLEANUP_FAILURE"),
    );

    await import("./index.js");

    expect(mocks.error.mock.calls).toEqual([
      [{ event: "startup_failed" }, "Server startup failed"],
      [{ event: "database_cleanup_failed" }, "Database cleanup failed"],
    ]);
    expect(mocks.disconnectDatabase).toHaveBeenCalledTimes(1);
    expect(process.exitCode).toBe(1);
  });
});
