import { describe, expect, it } from "vitest";
import { createUploadCapacity } from "./upload-capacity.js";

describe("createUploadCapacity", () => {
  it("admits up to the limit and rejects further acquisitions", () => {
    const capacity = createUploadCapacity(2);

    expect(capacity.tryAcquire()).toBeTypeOf("function");
    expect(capacity.tryAcquire()).toBeTypeOf("function");
    expect(capacity.tryAcquire()).toBeUndefined();
  });

  it("makes a released slot available again", () => {
    const capacity = createUploadCapacity(1);
    const release = capacity.tryAcquire();

    expect(release).toBeTypeOf("function");
    expect(capacity.tryAcquire()).toBeUndefined();

    release?.();

    expect(capacity.tryAcquire()).toBeTypeOf("function");
    expect(capacity.tryAcquire()).toBeUndefined();
  });

  it("does not release a replacement acquisition when an old release is called twice", () => {
    const capacity = createUploadCapacity(1);
    const release = capacity.tryAcquire();
    release?.();

    expect(capacity.tryAcquire()).toBeTypeOf("function");
    release?.();

    expect(capacity.tryAcquire()).toBeUndefined();
  });

  it("keeps release flags independent for each acquired slot", () => {
    const capacity = createUploadCapacity(2);
    const releaseFirst = capacity.tryAcquire();
    const releaseSecond = capacity.tryAcquire();

    releaseFirst?.();
    releaseSecond?.();

    expect(capacity.tryAcquire()).toBeTypeOf("function");
    expect(capacity.tryAcquire()).toBeTypeOf("function");
    expect(capacity.tryAcquire()).toBeUndefined();
  });

  it("keeps separate trackers independent", () => {
    const first = createUploadCapacity(1);
    const second = createUploadCapacity(1);

    expect(first.tryAcquire()).toBeTypeOf("function");
    expect(first.tryAcquire()).toBeUndefined();
    expect(second.tryAcquire()).toBeTypeOf("function");
  });

  it.each([0, -1, 1.5, NaN, Infinity, Number.MAX_SAFE_INTEGER + 1])(
    "rejects invalid capacity %s",
    (limit) => {
      expect(() => createUploadCapacity(limit)).toThrow(RangeError);
    },
  );
});
