import {
  compressionAvailable,
  decompressionAvailable,
} from "../protocol/compression.js";

export interface HandoffCapabilities {
  /** CompressionStream/DecompressionStream exist in this runtime. */
  compression: boolean;
  /**
   * Whether handoff works here at all. Compression is optional — encoding
   * degrades to uncompressed artifacts without it — so this is true in any
   * runtime with TextEncoder and JSON, which is all of them.
   */
  supported: boolean;
}

export function capabilities(): HandoffCapabilities {
  return {
    compression: compressionAvailable() && decompressionAvailable(),
    supported: typeof TextEncoder !== "undefined",
  };
}
