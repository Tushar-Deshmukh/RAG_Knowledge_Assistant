import { createServer } from "node:http";
import createApp from "./app.js";

export function createHttpServer() {
  return createServer(
    {
      requestTimeout: 30_000,
      headersTimeout: 10_000,
      connectionsCheckingInterval: 1_000,
    },
    createApp(),
  );
}
