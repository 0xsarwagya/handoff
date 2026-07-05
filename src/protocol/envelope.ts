import { HandoffError, type HandoffOperation } from "../errors.js";
import { FLAG_COMPRESSED, RESERVED_FLAGS_MASK } from "./constants.js";

export interface ParsedEnvelope {
  flags: number;
  compressed: boolean;
  payload: Uint8Array<ArrayBuffer>;
}

/** One flags byte, then the payload. Nothing else — versioning lives in the artifact prefix. */
export function packEnvelope(
  flags: number,
  payload: Uint8Array,
): Uint8Array<ArrayBuffer> {
  const output = new Uint8Array(1 + payload.length);
  output[0] = flags & 0xff;
  output.set(payload, 1);
  return output;
}

export function parseEnvelope(
  bytes: Uint8Array,
  operation: HandoffOperation,
): ParsedEnvelope {
  if (bytes.length < 2) {
    throw new HandoffError({
      code: "INVALID_HANDOFF",
      message: "artifact envelope is truncated",
      operation,
    });
  }
  const flags = bytes[0] ?? 0;
  if ((flags & RESERVED_FLAGS_MASK) !== 0) {
    throw new HandoffError({
      code: "UNSUPPORTED_VERSION",
      message: "artifact uses envelope flags this version does not understand",
      operation,
    });
  }
  return {
    flags,
    compressed: (flags & FLAG_COMPRESSED) !== 0,
    payload: bytes.slice(1),
  };
}
