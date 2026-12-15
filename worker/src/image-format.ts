import { failure } from "./firebase";

/** Drop color profiles inserted by Canvas encoders before storing the image. */
export function stripColorProfile(bytes: Uint8Array) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const ascii = (start: number, length: number) =>
    String.fromCharCode(...bytes.subarray(start, start + length));
  const keep: Uint8Array[] = [];
  const webp =
    bytes.length >= 12 &&
    ascii(0, 4) === "RIFF" &&
    ascii(8, 4) === "WEBP" &&
    view.getUint32(4, true) === bytes.length - 8;
  let removed = false;
  if (webp) {
    keep.push(bytes.subarray(0, 12));
    let cursor = 12;
    while (cursor + 8 <= bytes.length) {
      const length = view.getUint32(cursor + 4, true),
        end = cursor + 8 + length + (length % 2);
      if (end > bytes.length) return bytes;
      const kind = ascii(cursor, 4);
      if (kind === "ICCP") removed = true;
      else if (kind === "VP8X" && length === 10) {
        if (bytes[cursor + 8] & 0x20) removed = true;
        const header = bytes.slice(cursor, end);
        header[8] &= ~0x20;
        keep.push(header);
      } else keep.push(bytes.subarray(cursor, end));
      cursor = end;
    }
    if (cursor !== bytes.length) return bytes;
  } else if (bytes[0] === 0xff && bytes[1] === 0xd8) {
    keep.push(bytes.subarray(0, 2));
    let cursor = 2;
    for (;;) {
      if (cursor + 4 >= bytes.length || bytes[cursor] !== 0xff) return bytes;
      const marker = bytes[cursor + 1];
      if (marker === 0xda) {
        keep.push(bytes.subarray(cursor));
        break;
      }
      const size = view.getUint16(cursor + 2),
        end = cursor + 2 + size;
      if (size < 2 || end >= bytes.length) return bytes;
      if (
        marker === 0xe2 &&
        size >= 16 &&
        ascii(cursor + 4, 12) === "ICC_PROFILE\0"
      )
        removed = true;
      else keep.push(bytes.subarray(cursor, end));
      cursor = end;
    }
  }
  if (!removed) return bytes;
  const result = new Uint8Array(
    keep.reduce((size, part) => size + part.length, 0),
  );
  let offset = 0;
  for (const part of keep) {
    result.set(part, offset);
    offset += part.length;
  }
  if (webp) new DataView(result.buffer).setUint32(4, result.length - 8, true);
  return result;
}

export function imageFormat(bytes: Uint8Array) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const tag = (at: number) =>
    String.fromCharCode(...bytes.subarray(at, at + 4));
  let width = 0,
    height = 0,
    mime = "";
  if (
    bytes.length >= 30 &&
    tag(0) === "RIFF" &&
    tag(8) === "WEBP" &&
    view.getUint32(4, true) === bytes.length - 8
  ) {
    let still = false;
    for (let p = 12; p + 8 <= bytes.length;) {
      const kind = tag(p),
        length = view.getUint32(p + 4, true),
        start = p + 8;
      p = start + length + (length % 2);
      if (p > bytes.length) {
        width = 0;
        break;
      }
      if (kind === "VP8X" && length === 10 && !(bytes[start] & 0x2e)) continue;
      if (kind === "ALPH" && length > 0 && !still) continue;
      if (still || (kind !== "VP8 " && kind !== "VP8L")) {
        width = 0;
        break;
      }
      if (
        kind === "VP8 " &&
        length >= 10 &&
        bytes[start + 3] === 157 &&
        bytes[start + 4] === 1 &&
        bytes[start + 5] === 42
      ) {
        width = view.getUint16(start + 6, true) & 16383;
        height = view.getUint16(start + 8, true) & 16383;
      } else if (kind === "VP8L" && length >= 5 && bytes[start] === 47) {
        const size = view.getUint32(start + 1, true);
        width = (size & 16383) + 1;
        height = ((size >>> 14) & 16383) + 1;
      }
      still = true;
      if (bytes.length - p > 0 && bytes.length - p < 8) width = 0;
    }
    mime = "image/webp";
  } else if (
    bytes[0] === 255 &&
    bytes[1] === 216 &&
    bytes.at(-2) === 255 &&
    bytes.at(-1) === 217
  ) {
    for (let p = 2; p + 4 < bytes.length;) {
      if (bytes[p++] !== 255) break;
      const marker = bytes[p++],
        length = view.getUint16(p);
      if (
        length < 2 ||
        p + length >= bytes.length ||
        [0xe1, 0xe2, 0xed, 0xfe].includes(marker)
      ) {
        width = 0;
        break;
      }
      if (marker === 0xda && width) {
        mime = "image/jpeg";
        break;
      }
      if ([0xc0, 0xc1, 0xc2].includes(marker) && length >= 8) {
        height = view.getUint16(p + 3);
        width = view.getUint16(p + 5);
      }
      p += length;
    }
  }
  if (!mime || width < 1 || height < 1 || Math.max(width, height) > 1280)
    throw failure(
      400,
      "사진 형식을 확인할 수 없어요. 다른 사진을 선택해주세요.",
    );
  return { mime, width, height };
}
