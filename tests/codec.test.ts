import { describe, expect, it } from "vitest";

import { isHandoffError } from "../src/errors.js";
import {
  ARTIFACT_PATTERN,
  DECODE_OUTPUT_CAP_BYTES,
  QR_RECOMMENDED_ARTIFACT_CHARS,
} from "../src/protocol/constants.js";
import { decodeHandoff, encodeHandoff } from "../src/protocol/codec.js";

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

describe("encodeHandoff", () => {
  it("produces a well-formed artifact and honest metadata", async () => {
    const state = { type: "draft", version: 2, text: "hello from device A" };
    const encoded = await encodeHandoff(state);
    expect(encoded.artifact).toMatch(ARTIFACT_PATTERN);
    expect(encoded.size).toBeGreaterThan(0);
    expect(encoded.qrFriendly).toBe(true);
    await expect(decodeHandoff(encoded.artifact)).resolves.toEqual(state);
  });

  it("compresses repetitive state and skips compression when it loses", async () => {
    const repetitive = { rows: Array.from({ length: 80 }, () => "same row content") };
    const big = await encodeHandoff(repetitive);
    expect(big.compressed).toBe(true);
    await expect(decodeHandoff(big.artifact)).resolves.toEqual(repetitive);

    const tiny = await encodeHandoff({ a: 1 });
    expect(tiny.compressed).toBe(false);
    await expect(decodeHandoff(tiny.artifact)).resolves.toEqual({ a: 1 });
  });

  it("reports qrFriendly=false above the recommended artifact size", async () => {
    // Seeded xorshift noise — genuinely incompressible content.
    let seed = 0x9e3779b9;
    let noise = "";
    while (noise.length < 2000) {
      seed ^= seed << 13;
      seed ^= seed >>> 17;
      seed ^= seed << 5;
      seed >>>= 0;
      noise += seed.toString(36);
    }
    const encoded = await encodeHandoff({ noise });
    expect(encoded.artifact.length).toBeGreaterThan(QR_RECOMMENDED_ARTIFACT_CHARS);
    expect(encoded.qrFriendly).toBe(false);
    await expect(decodeHandoff(encoded.artifact)).resolves.toEqual({ noise });
  });

  it("rejects state over the limit with PAYLOAD_TOO_LARGE", async () => {
    await expectCode(encodeHandoff({ text: "x".repeat(9000) }), "PAYLOAD_TOO_LARGE");
    await expectCode(
      encodeHandoff({ text: "x".repeat(200) }, { limit: 100 }),
      "PAYLOAD_TOO_LARGE",
    );
  });

  describe("at the decoder's output cap", () => {
    const JSON_QUOTES_BYTES = 2;
    const largestText = "a".repeat(DECODE_OUTPUT_CAP_BYTES - JSON_QUOTES_BYTES);
    const limit = DECODE_OUTPUT_CAP_BYTES * 4;

    it("round-trips state of exactly the cap", async () => {
      const { artifact } = await encodeHandoff(largestText, { limit });
      expect((await decodeHandoff(artifact)) === largestText).toBe(true);
    });

    it("rejects state one byte over the cap, whatever the limit", async () => {
      await expectCode(encodeHandoff(`${largestText}a`, { limit }), "PAYLOAD_TOO_LARGE");
    });
  });

  it("rejects a nonsense limit", async () => {
    await expectCode(encodeHandoff({ a: 1 }, { limit: 0 }), "INVALID_HANDOFF");
    await expectCode(encodeHandoff({ a: 1 }, { limit: 1.5 }), "INVALID_HANDOFF");
  });
});

describe("decodeHandoff", () => {
  it("rejects malformed artifacts with INVALID_HANDOFF", async () => {
    for (const bad of [
      "",
      "nonsense",
      "ho1_",
      "ho1_!!!!",
      "ho1_ab cd",
      `ho1_${"A".repeat(40000)}`,
      42 as unknown as string,
      null as unknown as string,
    ]) {
      await expectCode(decodeHandoff(bad), "INVALID_HANDOFF");
    }
  });

  it("rejects future protocol versions with UNSUPPORTED_VERSION", async () => {
    await expectCode(decodeHandoff("ho2_AAAA"), "UNSUPPORTED_VERSION");
    await expectCode(decodeHandoff("ho42_AAAA"), "UNSUPPORTED_VERSION");
  });

  it("rejects reserved envelope flags with UNSUPPORTED_VERSION", async () => {
    // flags byte 0b0000_0010 (reserved bit) + one payload byte
    const { encodeBase64Url } = await import("../src/protocol/encoding.js");
    const artifact = `ho1_${encodeBase64Url(new Uint8Array([0b10, 0x31]))}`;
    await expectCode(decodeHandoff(artifact), "UNSUPPORTED_VERSION");
  });

  it("rejects truncated envelopes", async () => {
    const { encodeBase64Url } = await import("../src/protocol/encoding.js");
    const artifact = `ho1_${encodeBase64Url(new Uint8Array([0]))}`;
    await expectCode(decodeHandoff(artifact), "INVALID_HANDOFF");
  });

  it("rejects corrupted compressed payloads with DECOMPRESSION_FAILED", async () => {
    const { encodeBase64Url } = await import("../src/protocol/encoding.js");
    const artifact = `ho1_${encodeBase64Url(new Uint8Array([0b1, 0xde, 0xad, 0xbe, 0xef]))}`;
    await expectCode(decodeHandoff(artifact), "DECOMPRESSION_FAILED");
  });
});
