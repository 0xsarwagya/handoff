import { describe, expect, it } from "vitest";

import {
  decodeBase64Url,
  encodeBase64Url,
  utf8Bytes,
  utf8Decode,
} from "../src/protocol/encoding.js";

describe("base64url", () => {
  it("round-trips every byte value", () => {
    const bytes = new Uint8Array(256);
    for (let i = 0; i < 256; i += 1) {
      bytes[i] = i;
    }
    expect(decodeBase64Url(encodeBase64Url(bytes))).toEqual(bytes);
  });

  it("round-trips lengths that hit each remainder branch", () => {
    for (const length of [0, 1, 2, 3, 4, 31, 32, 33, 64]) {
      const bytes = new Uint8Array(length).map((_, i) => (i * 37 + 11) % 256);
      const encoded = encodeBase64Url(bytes);
      expect(encoded).not.toMatch(/[+/=]/);
      expect(decodeBase64Url(encoded)).toEqual(bytes);
    }
  });

  it("rejects standard-base64 and malformed input", () => {
    expect(() => decodeBase64Url("ab+c")).toThrow(SyntaxError);
    expect(() => decodeBase64Url("ab/c")).toThrow(SyntaxError);
    expect(() => decodeBase64Url("abc=")).toThrow(SyntaxError);
    expect(() => decodeBase64Url("a")).toThrow(SyntaxError);
    expect(() => decodeBase64Url("a b")).toThrow(SyntaxError);
  });
});

describe("utf8", () => {
  it("round-trips multilingual text and emoji", () => {
    const value = "hé ✓ ▶ ghost → 手渡し 🫥";
    expect(utf8Decode(utf8Bytes(value))).toBe(value);
  });

  it("rejects invalid utf-8 sequences", () => {
    expect(() => utf8Decode(new Uint8Array([0xff, 0xfe, 0xfd]))).toThrow();
  });
});
