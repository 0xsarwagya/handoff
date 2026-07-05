const BASE64URL_ALPHABET =
  "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";

const BASE64URL_LOOKUP: Record<string, number> = {};
for (let i = 0; i < BASE64URL_ALPHABET.length; i += 1) {
  const char = BASE64URL_ALPHABET[i];
  if (char !== undefined) {
    BASE64URL_LOOKUP[char] = i;
  }
}

export function utf8Bytes(value: string): Uint8Array<ArrayBuffer> {
  return new TextEncoder().encode(value) as Uint8Array<ArrayBuffer>;
}

export function utf8Decode(bytes: Uint8Array): string {
  return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
}

/** RFC 4648 base64url, no padding. */
export function encodeBase64Url(bytes: Uint8Array): string {
  let output = "";
  for (let i = 0; i < bytes.length; i += 3) {
    const a = bytes[i] ?? 0;
    const b = bytes[i + 1] ?? 0;
    const c = bytes[i + 2] ?? 0;
    const chunk = (a << 16) | (b << 8) | c;
    output += BASE64URL_ALPHABET[(chunk >>> 18) & 0b111111];
    output += BASE64URL_ALPHABET[(chunk >>> 12) & 0b111111];
    if (i + 1 < bytes.length) {
      output += BASE64URL_ALPHABET[(chunk >>> 6) & 0b111111];
    }
    if (i + 2 < bytes.length) {
      output += BASE64URL_ALPHABET[chunk & 0b111111];
    }
  }
  return output;
}

/** Strict base64url decode — throws on padding, whitespace, or foreign chars. */
export function decodeBase64Url(value: string): Uint8Array<ArrayBuffer> {
  if (value.length % 4 === 1) {
    throw new SyntaxError("base64url string has invalid length");
  }
  const remainder = value.length % 4;
  const byteLength =
    Math.floor(value.length / 4) * 3 + (remainder === 0 ? 0 : remainder - 1);
  const bytes = new Uint8Array(byteLength);
  let buffer = 0;
  let bitsInBuffer = 0;
  let offset = 0;
  for (const char of value) {
    const sextet = BASE64URL_LOOKUP[char];
    if (sextet === undefined) {
      throw new SyntaxError(`invalid base64url character: ${JSON.stringify(char)}`);
    }
    buffer = (buffer << 6) | sextet;
    bitsInBuffer += 6;
    if (bitsInBuffer >= 8) {
      bitsInBuffer -= 8;
      bytes[offset] = (buffer >>> bitsInBuffer) & 0xff;
      offset += 1;
    }
  }
  return bytes;
}
