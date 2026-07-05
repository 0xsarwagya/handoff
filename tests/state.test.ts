import { describe, expect, it } from "vitest";

import { isHandoffError } from "../src/errors.js";
import {
  deserializeState,
  serializeState,
  type HandoffState,
} from "../src/protocol/state.js";

function expectCode(fn: () => unknown, code: string): void {
  try {
    fn();
  } catch (error) {
    expect(isHandoffError(error)).toBe(true);
    if (isHandoffError(error)) {
      expect(error.code).toBe(code);
    }
    return;
  }
  expect.fail("expected a HandoffError");
}

describe("serializeState", () => {
  it("round-trips JSON-compatible values", () => {
    const values: HandoffState[] = [
      null,
      true,
      0,
      -1.5,
      "",
      "text with → unicode",
      [],
      [1, [2, [3]], null],
      { a: 1, nested: { b: [true, "x"] }, empty: {} },
    ];
    for (const value of values) {
      expect(deserializeState(serializeState(value, "encodeHandoff"), "decodeHandoff")).toEqual(
        value,
      );
    }
  });

  it("accepts null-prototype objects", () => {
    const bare = Object.create(null) as Record<string, HandoffState>;
    bare.key = "value";
    expect(() => serializeState(bare, "encodeHandoff")).not.toThrow();
  });

  it("rejects values JSON would silently corrupt", () => {
    expectCode(() => serializeState(undefined, "encodeHandoff"), "ENCODING_FAILED");
    expectCode(() => serializeState(Number.NaN, "encodeHandoff"), "ENCODING_FAILED");
    expectCode(() => serializeState(Number.POSITIVE_INFINITY, "encodeHandoff"), "ENCODING_FAILED");
    expectCode(() => serializeState({ at: new Date() }, "encodeHandoff"), "ENCODING_FAILED");
    expectCode(() => serializeState({ map: new Map() }, "encodeHandoff"), "ENCODING_FAILED");
    expectCode(() => serializeState({ fn: () => 1 }, "encodeHandoff"), "ENCODING_FAILED");
    expectCode(() => serializeState({ big: 1n }, "encodeHandoff"), "ENCODING_FAILED");
    expectCode(() => serializeState([undefined], "encodeHandoff"), "ENCODING_FAILED");
  });

  it("rejects cycles instead of hanging", () => {
    const cyclic: Record<string, unknown> = {};
    cyclic.self = cyclic;
    expectCode(() => serializeState(cyclic, "encodeHandoff"), "ENCODING_FAILED");
    const list: unknown[] = [];
    list.push(list);
    expectCode(() => serializeState(list, "encodeHandoff"), "ENCODING_FAILED");
  });

  it("allows the same object twice when it is not a cycle", () => {
    const shared = { s: 1 };
    expect(() => serializeState([shared, shared], "encodeHandoff")).not.toThrow();
  });
});

describe("deserializeState", () => {
  it("rejects non-JSON payloads with DECODING_FAILED", () => {
    expectCode(
      () => deserializeState(new Uint8Array([0x7b, 0x7b]), "decodeHandoff"),
      "DECODING_FAILED",
    );
  });
});
