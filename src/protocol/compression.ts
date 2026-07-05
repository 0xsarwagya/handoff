import { HandoffError, type HandoffOperation } from "../errors.js";

export function compressionAvailable(): boolean {
  return typeof CompressionStream !== "undefined";
}

export function decompressionAvailable(): boolean {
  return typeof DecompressionStream !== "undefined";
}

async function pump(
  stream: {
    readable: ReadableStream<Uint8Array>;
    writable: WritableStream<BufferSource>;
  },
  input: Uint8Array<ArrayBuffer>,
  outputCap: number,
): Promise<Uint8Array<ArrayBuffer>> {
  const writer = stream.writable.getWriter();
  // Capture write-side failures instead of letting them become unhandled
  // rejections — the read side surfaces the same stream error.
  let writeError: unknown;
  const writing = writer
    .write(input)
    .then(() => writer.close())
    .catch((error: unknown) => {
      writeError = error ?? new Error("stream write failed");
    });
  const reader = stream.readable.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) {
      break;
    }
    total += value.length;
    if (total > outputCap) {
      await reader.cancel();
      await writing;
      throw new RangeError("output exceeds cap");
    }
    chunks.push(value);
  }
  await writing;
  if (writeError !== undefined) {
    throw writeError;
  }
  const output = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    output.set(chunk, offset);
    offset += chunk.length;
  }
  return output;
}

export async function deflate(
  bytes: Uint8Array<ArrayBuffer>,
  operation: HandoffOperation,
): Promise<Uint8Array<ArrayBuffer>> {
  try {
    // Compressing can never legitimately exceed a generous multiple of the
    // input; the cap here only bounds pathological runtimes.
    return await pump(new CompressionStream("deflate-raw"), bytes, bytes.length * 2 + 1024);
  } catch (error) {
    throw new HandoffError({
      code: "ENCODING_FAILED",
      message: "compression failed in this runtime",
      operation,
      cause: error,
    });
  }
}

/**
 * Inflate with an output budget. The budget is the bomb defense: a tiny
 * artifact that inflates past the cap is rejected mid-stream, before the
 * memory is ever allocated in full.
 */
export async function inflate(
  bytes: Uint8Array<ArrayBuffer>,
  outputCap: number,
  operation: HandoffOperation,
): Promise<Uint8Array<ArrayBuffer>> {
  try {
    return await pump(new DecompressionStream("deflate-raw"), bytes, outputCap);
  } catch (error) {
    if (error instanceof RangeError) {
      throw new HandoffError({
        code: "DECODING_FAILED",
        message: `artifact decompresses past the ${outputCap}-byte cap — refusing`,
        operation,
        cause: error,
      });
    }
    throw new HandoffError({
      code: "DECOMPRESSION_FAILED",
      message: "artifact payload is not valid deflate-raw data",
      operation,
      cause: error,
    });
  }
}
