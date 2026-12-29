import { HandoffError, type HandoffOperation } from "../errors.js";
import {
  ARTIFACT_PATTERN,
  ARTIFACT_PREFIX,
  DECODE_OUTPUT_CAP_BYTES,
  DEFAULT_LIMIT_BYTES,
  FLAG_COMPRESSED,
  HARD_ARTIFACT_CHARS,
  QR_RECOMMENDED_ARTIFACT_CHARS,
} from "./constants.js";
import {
  compressionAvailable,
  decompressionAvailable,
  deflate,
  inflate,
} from "./compression.js";
import { decodeBase64Url, encodeBase64Url } from "./encoding.js";
import { packEnvelope, parseEnvelope } from "./envelope.js";
import { deserializeState, serializeState, type HandoffState } from "./state.js";

export interface EncodeHandoffOptions {
  /**
   * Cap on the serialized state size in bytes. Defaults to 8192 — past
   * that, inline transfer stops being the right transport and the error
   * says so instead of generating an unusable artifact. Values above the
   * decoder's 1 MiB output cap behave as 1 MiB.
   */
  limit?: number;
}

export interface EncodedHandoff {
  /** The transfer artifact — a self-contained, URL-safe string. */
  artifact: string;
  /** Serialized state size in bytes, before compression and encoding. */
  size: number;
  /** Whether the artifact is small enough to scan reliably as a QR code. */
  qrFriendly: boolean;
  /** Whether deflate actually shrank this payload. */
  compressed: boolean;
}

/** Payloads smaller than this skip compression — deflate overhead loses. */
const COMPRESSION_THRESHOLD_BYTES = 64;

export async function encodeHandoff(
  state: HandoffState,
  options: EncodeHandoffOptions = {},
  operation: HandoffOperation = "encodeHandoff",
): Promise<EncodedHandoff> {
  const limit = options.limit ?? DEFAULT_LIMIT_BYTES;
  if (!Number.isSafeInteger(limit) || limit <= 0) {
    throw new HandoffError({
      code: "INVALID_HANDOFF",
      message: "options.limit must be a positive integer",
      operation,
    });
  }

  const effectiveLimit = Math.min(limit, DECODE_OUTPUT_CAP_BYTES);
  const serialized = serializeState(state, operation);
  if (serialized.length > effectiveLimit) {
    throw new HandoffError({
      code: "PAYLOAD_TOO_LARGE",
      message: `state serializes to ${serialized.length} bytes, over the ${effectiveLimit}-byte limit — inline transfer is for small state`,
      operation,
    });
  }

  let payload: Uint8Array<ArrayBuffer> = serialized;
  let compressed = false;
  if (compressionAvailable() && serialized.length >= COMPRESSION_THRESHOLD_BYTES) {
    const deflated = await deflate(serialized, operation);
    if (deflated.length < serialized.length) {
      payload = deflated;
      compressed = true;
    }
  }

  const artifact =
    ARTIFACT_PREFIX +
    encodeBase64Url(packEnvelope(compressed ? FLAG_COMPRESSED : 0, payload));
  if (artifact.length > HARD_ARTIFACT_CHARS) {
    throw new HandoffError({
      code: "PAYLOAD_TOO_LARGE",
      message: `artifact would be ${artifact.length} characters, over the ${HARD_ARTIFACT_CHARS}-character hard cap`,
      operation,
    });
  }

  return {
    artifact,
    size: serialized.length,
    qrFriendly: artifact.length <= QR_RECOMMENDED_ARTIFACT_CHARS,
    compressed,
  };
}

export async function decodeHandoff(
  artifact: unknown,
  operation: HandoffOperation = "decodeHandoff",
): Promise<HandoffState> {
  if (typeof artifact !== "string" || artifact.length === 0) {
    throw new HandoffError({
      code: "INVALID_HANDOFF",
      message: "artifact must be a non-empty string",
      operation,
    });
  }
  // Bound the input before any parsing or allocation.
  if (artifact.length > HARD_ARTIFACT_CHARS) {
    throw new HandoffError({
      code: "INVALID_HANDOFF",
      message: `artifact is ${artifact.length} characters, over the ${HARD_ARTIFACT_CHARS}-character hard cap`,
      operation,
    });
  }
  if (!ARTIFACT_PATTERN.test(artifact)) {
    const version = /^ho([0-9]+)_/.exec(artifact);
    if (version !== null && version[1] !== "1") {
      throw new HandoffError({
        code: "UNSUPPORTED_VERSION",
        message: `artifact uses handoff protocol version ${version[1]}, this build speaks version 1`,
        operation,
      });
    }
    throw new HandoffError({
      code: "INVALID_HANDOFF",
      message: "artifact is not a well-formed handoff",
      operation,
    });
  }

  let envelopeBytes: Uint8Array<ArrayBuffer>;
  try {
    envelopeBytes = decodeBase64Url(artifact.slice(ARTIFACT_PREFIX.length));
  } catch (error) {
    throw new HandoffError({
      code: "INVALID_HANDOFF",
      message: "artifact is not valid base64url",
      operation,
      cause: error,
    });
  }

  const envelope = parseEnvelope(envelopeBytes, operation);
  let payload = envelope.payload;
  if (envelope.compressed) {
    if (!decompressionAvailable()) {
      throw new HandoffError({
        code: "UNSUPPORTED",
        message:
          "artifact is compressed and this runtime has no DecompressionStream",
        operation,
      });
    }
    payload = await inflate(payload, DECODE_OUTPUT_CAP_BYTES, operation);
  }

  return deserializeState(payload, operation);
}
