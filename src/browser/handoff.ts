import { HandoffError } from "../errors.js";
import {
  decodeHandoff,
  encodeHandoff,
  type EncodeHandoffOptions,
} from "../protocol/codec.js";
import {
  ARTIFACT_PATTERN,
  FRAGMENT_PARAM,
  QR_RECOMMENDED_CHARS,
} from "../protocol/constants.js";
import type { HandoffState } from "../protocol/state.js";

export interface CreateHandoffOptions {
  /**
   * The URL that receives handoffs — usually the page that calls
   * `receive()`. Relative URLs resolve against the current location.
   */
  receiveUrl: string;
}

export interface HandoffOffer {
  /** The complete shareable URL: receiveUrl + #handoff=<artifact>. Render this as the QR code. */
  url: string;
  /** The bare artifact, for apps with their own scanner — a phone camera can't open it. */
  artifact: string;
  /** Serialized state size in bytes. */
  size: number;
  /** Whether `url` is short enough to scan reliably as a QR code. */
  qrFriendly: boolean;
  transport: "inline";
}

export interface ReceiveOptions {
  /**
   * After a successful receive from the current location, the fragment is
   * removed via history.replaceState so the artifact does not linger in
   * the address bar or session history. Set false to keep it.
   */
  scrub?: boolean;
}

export interface Handoff {
  create(state: HandoffState, options?: EncodeHandoffOptions): Promise<HandoffOffer>;
  /**
   * Receives a handoff from a URL, a bare artifact, or — with no argument —
   * the current location's fragment.
   */
  receive(input?: string, options?: ReceiveOptions): Promise<HandoffState>;
  /** Whether the current location carries a handoff fragment. */
  peek(): boolean;
}

/** Extracts an artifact from a URL fragment, a bare artifact, or null. */
export function extractArtifact(input: string): string | null {
  if (ARTIFACT_PATTERN.test(input)) {
    return input;
  }
  const hashIndex = input.indexOf("#");
  if (hashIndex === -1) {
    return null;
  }
  const fragment = input.slice(hashIndex + 1);
  const match = new RegExp(`(?:^|&)${FRAGMENT_PARAM}=([^&]*)`).exec(fragment);
  return match?.[1] ?? null;
}

function currentLocation(operation: "receive" | "create"): Location {
  if (typeof location === "undefined") {
    throw new HandoffError({
      code: "UNSUPPORTED",
      message: "no current location in this runtime — pass a URL or artifact explicitly",
      operation,
    });
  }
  return location;
}

function scrubFragment(): void {
  if (typeof history === "undefined" || typeof location === "undefined") {
    return;
  }
  const fragment = location.hash.replace(/^#/, "");
  const remaining = fragment
    .split("&")
    .filter((part) => !part.startsWith(`${FRAGMENT_PARAM}=`))
    .join("&");
  const base = location.pathname + location.search;
  history.replaceState(history.state, "", remaining ? `${base}#${remaining}` : base);
}

export function createHandoff(options: CreateHandoffOptions): Handoff {
  if (typeof options?.receiveUrl !== "string" || options.receiveUrl.length === 0) {
    throw new HandoffError({
      code: "INVALID_HANDOFF",
      message: "options.receiveUrl must be a non-empty string",
      operation: "createHandoff",
    });
  }
  const { receiveUrl } = options;

  return {
    async create(state, encodeOptions = {}) {
      const encoded = await encodeHandoff(state, encodeOptions, "create");
      const base =
        typeof location === "undefined"
          ? receiveUrl
          : new URL(receiveUrl, location.href).toString();
      const separator = base.includes("#") ? "&" : "#";
      const url = `${base}${separator}${FRAGMENT_PARAM}=${encoded.artifact}`;
      return {
        url,
        artifact: encoded.artifact,
        size: encoded.size,
        qrFriendly: url.length <= QR_RECOMMENDED_CHARS,
        transport: "inline",
      };
    },

    async receive(input, receiveOptions = {}) {
      const fromLocation = input === undefined;
      const source = input ?? currentLocation("receive").href;
      const artifact = extractArtifact(source);
      if (artifact === null) {
        throw new HandoffError({
          code: "INVALID_HANDOFF",
          message: fromLocation
            ? "the current location does not carry a handoff"
            : "the given input does not carry a handoff",
          operation: "receive",
        });
      }
      const state = await decodeHandoff(artifact, "receive");
      if (fromLocation && (receiveOptions.scrub ?? true)) {
        scrubFragment();
      }
      return state;
    },

    peek() {
      if (typeof location === "undefined") {
        return false;
      }
      return extractArtifact(location.href) !== null;
    },
  };
}
