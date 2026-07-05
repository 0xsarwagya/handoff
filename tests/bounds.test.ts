import { describe, expect, it } from "vitest";

import { isHandoffError } from "../src/errors.js";
import { decodeHandoff } from "../src/protocol/codec.js";
import {
  DECODE_OUTPUT_CAP_BYTES,
  FLAG_COMPRESSED,
} from "../src/protocol/constants.js";
import { deflate } from "../src/protocol/compression.js";
import { encodeBase64Url } from "../src/protocol/encoding.js";
import { packEnvelope } from "../src/protocol/envelope.js";

async function expectCode(promise: Promise<unknown>, code: string): Promise<void> {
  try {
    await promise;
  } catch (error) {
    expect(isHandoffError(error)).toBe(true);
    if (isHandoffError(error)) {
      expect(error.code).toBe(code);
    }
    return;
  }
  expect.fail("expected a HandoffError");
}

describe("decoder bounds", () => {
  it("refuses a decompression bomb mid-stream", async () => {
    // 8 MiB of zeros deflates to a few KiB — a classic bomb shape. The
    // decoder must stop at the output cap, not inflate the whole thing.
    const zeros = new Uint8Array(8 * 1024 * 1024);
    expect(zeros.length).toBeGreaterThan(DECODE_OUTPUT_CAP_BYTES);
    const bomb = await deflate(zeros, "encodeHandoff");
    const artifact = `ho1_${encodeBase64Url(packEnvelope(FLAG_COMPRESSED, bomb))}`;
    await expectCode(decodeHandoff(artifact), "DECODING_FAILED");
  });

  it("bounds artifact length before doing any work", async () => {
    const oversized = `ho1_${"A".repeat(40000)}`;
    const start = performance.now();
    await expectCode(decodeHandoff(oversized), "INVALID_HANDOFF");
    expect(performance.now() - start).toBeLessThan(50);
  });

  it("rejects an uncompressed payload that is not valid UTF-8 JSON", async () => {
    const artifact = `ho1_${encodeBase64Url(packEnvelope(0, new Uint8Array([0xff, 0xfe])))}`;
    await expectCode(decodeHandoff(artifact), "DECODING_FAILED");
  });
});
