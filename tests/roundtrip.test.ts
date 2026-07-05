import { describe, expect, it } from "vitest";

import { decodeHandoff, encodeHandoff } from "../src/protocol/codec.js";
import type { HandoffState } from "../src/protocol/state.js";

/**
 * Property: decode(encode(state)) deep-equals state for every
 * JSON-compatible value. Hand-rolled seeded generator — deterministic
 * failures, no dependency.
 */

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a += 0x6d2b79f5;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const ALPHABET =
  "abcdefghijklmnopqrstuvwxyz0123456789 ✓→手🫥\"\\{}[]<>#&?=%\n\t";

function randomString(random: () => number, maxLength: number): string {
  const length = Math.floor(random() * maxLength);
  let value = "";
  for (let i = 0; i < length; i += 1) {
    value += ALPHABET[Math.floor(random() * ALPHABET.length)];
  }
  return value;
}

function randomState(random: () => number, depth: number): HandoffState {
  const roll = random();
  if (depth <= 0 || roll < 0.35) {
    const scalar = random();
    if (scalar < 0.15) return null;
    if (scalar < 0.3) return random() < 0.5;
    if (scalar < 0.6) {
      const n = (random() - 0.5) * 2 ** Math.floor(random() * 40);
      const value = random() < 0.3 ? Math.trunc(n) : n;
      // JSON collapses -0 to 0 by design; the codec inherits that.
      return Object.is(value, -0) ? 0 : value;
    }
    return randomString(random, 24);
  }
  if (roll < 0.65) {
    return Array.from({ length: Math.floor(random() * 6) }, () =>
      randomState(random, depth - 1),
    );
  }
  const object: { [key: string]: HandoffState } = {};
  const entries = Math.floor(random() * 6);
  for (let i = 0; i < entries; i += 1) {
    object[randomString(random, 12) || `k${i}`] = randomState(random, depth - 1);
  }
  return object;
}

describe("round-trip property", () => {
  it("decode(encode(state)) === state for 300 generated states", async () => {
    const random = mulberry32(0xdecafbad);
    for (let i = 0; i < 300; i += 1) {
      const state = randomState(random, 4);
      const encoded = await encodeHandoff(state, { limit: 65536 });
      const decoded = await decodeHandoff(encoded.artifact);
      expect(decoded, `case ${i}`).toEqual(state);
    }
  }, 30_000);

  it("collapses -0 to 0, exactly as JSON defines", async () => {
    const encoded = await encodeHandoff({ n: -0 });
    const decoded = (await decodeHandoff(encoded.artifact)) as { n: number };
    expect(Object.is(decoded.n, 0)).toBe(true);
  });

  it("survives states straddling the compression threshold", async () => {
    for (let length = 56; length <= 72; length += 1) {
      const state = { text: "a".repeat(length) };
      const encoded = await encodeHandoff(state);
      await expect(decodeHandoff(encoded.artifact)).resolves.toEqual(state);
    }
  });
});
