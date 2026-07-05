/**
 * Deterministic protocol v1 test vectors, generated once from the real
 * implementation and pinned.
 *
 * The uncompressed vector is pinned byte-exact: small state skips
 * compression, so the whole artifact is deterministic in every runtime.
 * The compressed vector is pinned in the DECODE direction only — deflate
 * output is not guaranteed byte-identical across engines (the same lesson
 * WebKit taught Ghost about hedged signatures), but inflating pinned bytes
 * is deterministic everywhere. Round-trip equality covers the encode side.
 *
 * This module must stay runnable in both Node (vitest) and browsers
 * (Playwright fixture pages) — no node: imports, no DOM.
 */
import { decodeHandoff, encodeHandoff } from "../src/protocol/codec.js";
import type { HandoffState } from "../src/protocol/state.js";

export const UNCOMPRESSED_STATE: HandoffState = {
  type: "note",
  v: 1,
  text: "hi ✓",
};

export const UNCOMPRESSED_ARTIFACT =
  "ho1_AHsidHlwZSI6Im5vdGUiLCJ2IjoxLCJ0ZXh0IjoiaGkg4pyTIn0";

export const UNCOMPRESSED_SIZE = 37;

export const COMPRESSED_STATE: HandoffState = {
  type: "draft",
  v: 2,
  lines: Array.from({ length: 24 }, (_, i) => `line ${i} — the same shape repeats`),
  accent: "#c9705a",
};

export const COMPRESSED_ARTIFACT =
  "ho1_AY3SMQrCQBSE4as8xnaLvNUYs1cRi8f6JIKGkF0CIoKH8ISeRNBeppvirz7mjnqbHAnH2U4VAQtSDLicRy9I---QRt7Pl9TBpdjVpQw2ucw-udWCXyxKNJFo1kSzIZqWaLZE0xHNjmh6xpCCZqSVoVbGWhlsZbSV4VbGWxlwZcQjIx6pbzPi8a_4IcBy9rEiYZX7rmkNjw8";

export const COMPRESSED_SIZE = 929;

export interface VectorCheck {
  name: string;
  pass: boolean;
  detail?: string;
}

export interface VectorReport {
  pass: boolean;
  checks: VectorCheck[];
}

function deepEqual(a: unknown, b: unknown): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}

/** Recomputes every pinned value with the implementation under test. */
export async function runVectorChecks(): Promise<VectorReport> {
  const checks: VectorCheck[] = [];
  const push = (name: string, pass: boolean, detail?: string) => {
    checks.push(detail !== undefined && !pass ? { name, pass, detail } : { name, pass });
  };

  // 1. Uncompressed encode is byte-exact.
  const uncompressed = await encodeHandoff(UNCOMPRESSED_STATE);
  push(
    "uncompressed artifact",
    uncompressed.artifact === UNCOMPRESSED_ARTIFACT,
    `got ${uncompressed.artifact}`,
  );
  push("uncompressed size", uncompressed.size === UNCOMPRESSED_SIZE);
  push("uncompressed flag", !uncompressed.compressed);

  // 2. Both pinned artifacts decode to the pinned state.
  push(
    "uncompressed decode",
    deepEqual(await decodeHandoff(UNCOMPRESSED_ARTIFACT), UNCOMPRESSED_STATE),
  );
  push(
    "compressed decode",
    deepEqual(await decodeHandoff(COMPRESSED_ARTIFACT), COMPRESSED_STATE),
  );

  // 3. Compressed state round-trips through this engine's own deflate.
  const compressed = await encodeHandoff(COMPRESSED_STATE);
  push("compressed flag", compressed.compressed);
  push("compressed size", compressed.size === COMPRESSED_SIZE);
  push(
    "compressed round-trip",
    deepEqual(await decodeHandoff(compressed.artifact), COMPRESSED_STATE),
  );

  return { pass: checks.every((check) => check.pass), checks };
}
