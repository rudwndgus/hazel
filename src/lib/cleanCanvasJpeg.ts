/** Canvas already rotated the pixels. Drop auxiliary JPEG segments before upload and storage. */
export function cleanCanvasJpeg(bytes: Uint8Array) {
  if (bytes[0] !== 255 || bytes[1] !== 216) return bytes;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const output = new Uint8Array(bytes.length);
  output.set(bytes.subarray(0, 2));
  let cursor = 2,
    written = 2;
  while (cursor + 4 < bytes.length && bytes[cursor] === 255) {
    while (bytes[cursor] === 255) cursor++;
    if (cursor + 3 >= bytes.length) return bytes;
    const marker = bytes[cursor++];
    const length = view.getUint16(cursor);
    const end = cursor + length;
    if (length < 2 || end >= bytes.length) return bytes;
    if (marker === 0xda) {
      output.set(bytes.subarray(cursor - 2), written);
      return output.slice(0, written + bytes.length - cursor + 2);
    }
    // Keep JFIF and Adobe color transform. Remove EXIF, XMP, ICC, IPTC and comments.
    if (
      !(marker >= 0xe1 && marker <= 0xef && marker !== 0xee) &&
      marker !== 0xfe
    ) {
      output.set(bytes.subarray(cursor - 2, end), written);
      written += length + 2;
    }
    cursor = end;
  }
  return bytes;
}
