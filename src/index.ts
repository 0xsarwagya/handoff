export { capabilities } from "./browser/capabilities.js";
export type { HandoffCapabilities } from "./browser/capabilities.js";
export { createHandoff, extractArtifact } from "./browser/handoff.js";
export type {
  CreateHandoffOptions,
  Handoff,
  HandoffOffer,
  ReceiveOptions,
} from "./browser/handoff.js";

export { decodeHandoff, encodeHandoff } from "./protocol/codec.js";
export type { EncodedHandoff, EncodeHandoffOptions } from "./protocol/codec.js";
export type { HandoffState } from "./protocol/state.js";

export { HandoffError, isHandoffError } from "./errors.js";
export type { HandoffErrorCode, HandoffOperation } from "./errors.js";
