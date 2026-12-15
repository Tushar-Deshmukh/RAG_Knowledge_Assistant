import { parseEnv } from "./config/env.js";
import { logger } from "./common/logging/logger.js";
import { createHttpServer } from "./server.js";
import { once } from "node:events";
import { connectDatabase, disconnectDatabase } from "./config/database.js";

async function main(): Promise<void> {
  const config = parseEnv(process.env);
  await connectDatabase(config.MONGODB_URI, config.MONGODB_DB_NAME);
  const server = createHttpServer();

  server.listen(config.PORT);
  await once(server, "listening");
  logger.info(
    { event: "server_started", port: config.PORT },
    "Server listening",
  );
}

await main().catch(async () => {
  logger.error({ event: "startup_failed" }, "Server startup failed");
  process.exitCode = 1;

  try {
    await disconnectDatabase();
  } catch {
    logger.error(
      { event: "database_cleanup_failed" },
      "Database cleanup failed",
    );
  }
});
