import { existsSync } from "node:fs";
import { loadEnvFile } from "node:process";
import { defineConfig } from "vitest/config";

if (existsSync(".env")) loadEnvFile(".env");

export default defineConfig({
  test: {
    include: ["src/**/*.integration.ts"],
    fileParallelism: false,
    testTimeout: 45_000,
    hookTimeout: 45_000,
  },
});
