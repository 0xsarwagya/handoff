import { HandoffError, type HandoffOperation } from "../errors.js";
import { utf8Bytes, utf8Decode } from "./encoding.js";

/**
 * What Handoff moves: JSON-compatible values, nothing else. No class
 * instances, no functions, no cycles, no NaN pretending to be null.
 * Applications that need binary state need an explicit binary primitive,
 * not JSON contortions.
 */
export type HandoffState =
  | null
  | boolean
  | number
  | string
  | HandoffState[]
  | { [key: string]: HandoffState };

function assertTransferable(
  value: unknown,
  operation: HandoffOperation,
  path: string,
  seen: WeakSet<object>,
): asserts value is HandoffState {
  if (value === null || typeof value === "boolean" || typeof value === "string") {
    return;
  }
  if (typeof value === "number") {
    if (!Number.isFinite(value)) {
      throw new HandoffError({
        code: "ENCODING_FAILED",
        message: `state contains a non-finite number at ${path} — JSON would silently turn it into null`,
        operation,
      });
    }
    return;
  }
  if (Array.isArray(value)) {
    if (seen.has(value)) {
      throw new HandoffError({
        code: "ENCODING_FAILED",
        message: `state contains a cycle at ${path}`,
        operation,
      });
    }
    seen.add(value);
    for (let i = 0; i < value.length; i += 1) {
      assertTransferable(value[i], operation, `${path}[${i}]`, seen);
    }
    seen.delete(value);
    return;
  }
  if (typeof value === "object") {
    const prototype = Object.getPrototypeOf(value);
    if (prototype !== Object.prototype && prototype !== null) {
      throw new HandoffError({
        code: "ENCODING_FAILED",
        message: `state contains a non-plain object at ${path} — JSON would silently reshape it`,
        operation,
      });
    }
    if (seen.has(value)) {
      throw new HandoffError({
        code: "ENCODING_FAILED",
        message: `state contains a cycle at ${path}`,
        operation,
      });
    }
    seen.add(value);
    for (const [key, entry] of Object.entries(value)) {
      assertTransferable(entry, operation, `${path}.${key}`, seen);
    }
    seen.delete(value);
    return;
  }
  throw new HandoffError({
    code: "ENCODING_FAILED",
    message: `state contains a value JSON cannot carry (${typeof value}) at ${path}`,
    operation,
  });
}

export function serializeState(
  state: unknown,
  operation: HandoffOperation,
): Uint8Array<ArrayBuffer> {
  assertTransferable(state, operation, "state", new WeakSet());
  return utf8Bytes(JSON.stringify(state));
}

export function deserializeState(
  bytes: Uint8Array,
  operation: HandoffOperation,
): HandoffState {
  try {
    return JSON.parse(utf8Decode(bytes)) as HandoffState;
  } catch (error) {
    throw new HandoffError({
      code: "DECODING_FAILED",
      message: "artifact payload is not valid JSON state",
      operation,
      cause: error,
    });
  }
}
