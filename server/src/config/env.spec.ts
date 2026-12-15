import { describe, expect, it } from "vitest";
import { parseEnv } from "./env.js";

const validEnv = { MONGODB_URI: "mongodb://127.0.0.1:27017" };

describe("parseEnv", () => {
  it("defaults PORT to 3000 when missing", () => {
    const result = parseEnv({ ...validEnv });
    expect(result.PORT).toBe(3000);
  });

  it("converts a valid port string into a number", () => {
    const result = parseEnv({ ...validEnv, PORT: "4000" });
    expect(result.PORT).toBe(4000);
  });

  it("accepts the minimum port 1", () => {
    const result = parseEnv({ ...validEnv, PORT: "1" });
    expect(result.PORT).toBe(1);
  });

  it("accepts the maximum port 65535", () => {
    const result = parseEnv({ ...validEnv, PORT: "65535" });
    expect(result.PORT).toBe(65535);
  });

  it("rejects a nonnumeric port", () => {
    expect(() => parseEnv({ ...validEnv, PORT: "hello" })).toThrow(
      "Invalid environment configuration.",
    );
  });

  for (const port of ["", " ", "0", "-1", "3.5", "65536"]) {
    it(`rejects invalid PORT ${JSON.stringify(port)}`, () => {
      expect(() => parseEnv({ ...validEnv, PORT: port })).toThrow(
        "Invalid environment configuration.",
      );
    });
  }

  it.each(["mongodb://127.0.0.1:27017", "mongodb+srv://example.invalid/"])(
    "accepts the MongoDB URI scheme in %s",
    (uri) => {
      expect(parseEnv({ MONGODB_URI: uri }).MONGODB_URI).toBe(uri);
    },
  );

  it.each([undefined, "", "   "])(
    "rejects missing or blank MONGODB_URI %s",
    (uri) => {
      expect(() => parseEnv({ MONGODB_URI: uri })).toThrow(
        "Invalid environment configuration.",
      );
    },
  );

  it.each(["https://example.invalid", "not-a-uri", "mongodb:/127.0.0.1"])(
    "rejects an unsupported URI prefix %s",
    (uri) => {
      expect(() => parseEnv({ MONGODB_URI: uri })).toThrow(
        "Invalid environment configuration.",
      );
    },
  );

  it("trims surrounding whitespace from the MongoDB URI", () => {
    const result = parseEnv({ MONGODB_URI: "  mongodb://127.0.0.1:27017  " });
    expect(result.MONGODB_URI).toBe("mongodb://127.0.0.1:27017");
  });

  it("defaults the database name when missing", () => {
    expect(parseEnv({ ...validEnv }).MONGODB_DB_NAME).toBe(
      "rag_knowledge_assistant",
    );
  });

  it("accepts and trims an explicitly configured database name", () => {
    const result = parseEnv({ ...validEnv, MONGODB_DB_NAME: "  rag_test  " });
    expect(result.MONGODB_DB_NAME).toBe("rag_test");
  });

  it.each(["", "   "])("rejects a blank database name %s", (name) => {
    expect(() => parseEnv({ ...validEnv, MONGODB_DB_NAME: name })).toThrow(
      "Invalid environment configuration.",
    );
  });

  it("does not expose credentials from invalid configuration in the error", () => {
    expect(() =>
      parseEnv({
        MONGODB_URI: "https://TEST_USER:TEST_SECRET@example.invalid",
      }),
    ).toThrow(/^Invalid environment configuration\.$/);
  });
});
