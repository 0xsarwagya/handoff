/**
 * Protocol v1 = JSON state, optional deflate-raw compression, a one-byte
 * flags envelope, base64url encoding. The `1` in the artifact prefix names
 * exactly this pipeline.
 */
export const PROTOCOL_VERSION = 1;

export const ARTIFACT_PREFIX = "ho1_";

export const ARTIFACT_PATTERN = /^ho1_[A-Za-z0-9_-]+$/;

/** The fragment parameter the browser helpers read and write. */
export const FRAGMENT_PARAM = "handoff";

/** Envelope flags — bits 1–7 are reserved and must be zero in v1. */
export const FLAG_COMPRESSED = 0b0000_0001;
export const RESERVED_FLAGS_MASK = 0b1111_1110;

/**
 * Physical limits, measured stance (2026):
 *
 * QR capacity tops out at 2,953 bytes on paper, but scanning reliability
 * collapses well before that — common decoders manage single-digit success
 * rates at version 20+. Screen-to-phone is more forgiving than print, and
 * still an artifact around 1,000 characters is where "scans first try"
 * stops being dependable. Links tolerate far more than cameras do, so the
 * inline hard cap is set by URL pragmatics instead.
 */

/** Above this artifact length, offer.qrFriendly reports false. */
export const QR_RECOMMENDED_ARTIFACT_CHARS = 1000;

/** Default cap on serialized state bytes before encoding. */
export const DEFAULT_LIMIT_BYTES = 8192;

/** Decoder rejects artifacts longer than this before any allocation. */
export const HARD_ARTIFACT_CHARS = 32768;

/** Decompression output budget — anything past this is a bomb, not state. */
export const DECODE_OUTPUT_CAP_BYTES = 1024 * 1024;
