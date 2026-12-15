export function createUploadCapacity(limit: number) {
  if (!Number.isSafeInteger(limit) || limit < 1) {
    throw new RangeError("Upload capacity must be a positive safe integer.");
  }

  let active = 0;

  return {
    tryAcquire(): (() => void) | undefined {
      if (active >= limit) return undefined;

      active++;
      let released = false;

      return () => {
        if (released) return;

        released = true;
        active--;
      };
    },
  };
}
