export type HandoffErrorCode =
  | "UNSUPPORTED"
  | "INVALID_HANDOFF"
  | "UNSUPPORTED_VERSION"
  | "PAYLOAD_TOO_LARGE"
  | "ENCODING_FAILED"
  | "DECODING_FAILED"
  | "DECOMPRESSION_FAILED";

export type HandoffOperation =
  | "createHandoff"
  | "encodeHandoff"
  | "decodeHandoff"
  | "create"
  | "receive"
  | "capabilities";

export class HandoffError extends Error {
  readonly code: HandoffErrorCode;
  readonly operation: HandoffOperation;

  constructor(options: {
    code: HandoffErrorCode;
    message: string;
    operation: HandoffOperation;
    cause?: unknown;
  }) {
    super(options.message, { cause: options.cause });
    this.name = "HandoffError";
    this.code = options.code;
    this.operation = options.operation;
  }
}

export function isHandoffError(value: unknown): value is HandoffError {
  return value instanceof HandoffError;
}
