import { expect, test } from "@playwright/test";

/**
 * A runtime without Compression Streams must still hand state off —
 * uncompressed — and must refuse compressed artifacts with a typed error.
 * Chromium-only: the code paths are engine-independent.
 */

type UnsupportedResult = {
  compression: boolean;
  supported: boolean;
  roundTripped: boolean | null;
  compressedDecodeCode: string | null;
};

test("degrades to uncompressed transfer without Compression Streams", async ({
  page,
}) => {
  await page.goto("/unsupported.html");
  await page.waitForFunction(() => window.__done === true);
  const result = await page.evaluate(
    () => (window as unknown as { __result: UnsupportedResult }).__result,
  );
  expect(result.compression).toBe(false);
  expect(result.supported).toBe(true);
  expect(result.roundTripped).toBe(true);
  expect(result.compressedDecodeCode).toBe("UNSUPPORTED");
});
