/** ZIP with stored entries. Images are already compressed. */
export function zipFiles(files: { name: string; data: Uint8Array }[]) {
  const encoder = new TextEncoder(),
    parts: BlobPart[] = [],
    central: Uint8Array<ArrayBuffer>[] = [];
  const table = Uint32Array.from({ length: 256 }, (_, index) => {
    let value = index;
    for (let bit = 0; bit < 8; bit++)
      value = (value >>> 1) ^ (value & 1 ? 0xedb88320 : 0);
    return value;
  });
  let offset = 0,
    directorySize = 0;
  for (const file of files) {
    const name = encoder.encode(file.name);
    let crc = 0xffffffff;
    for (const byte of file.data) crc = (crc >>> 8) ^ table[(crc ^ byte) & 255];
    crc = (crc ^ 0xffffffff) >>> 0;
    const header = new Uint8Array(30 + name.length),
      view = new DataView(header.buffer);
    const entry = new Uint8Array(46 + name.length),
      directory = new DataView(entry.buffer);
    view.setUint32(0, 0x04034b50, true);
    view.setUint16(4, 20, true);
    view.setUint16(6, 0x800, true);
    view.setUint32(14, crc, true);
    view.setUint32(18, file.data.length, true);
    view.setUint32(22, file.data.length, true);
    view.setUint16(26, name.length, true);
    header.set(name, 30);
    directory.setUint32(0, 0x02014b50, true);
    directory.setUint16(4, 20, true);
    entry.set(header.subarray(4, 28), 6);
    directory.setUint32(42, offset, true);
    entry.set(name, 46);
    parts.push(header, new Uint8Array(file.data));
    central.push(entry);
    offset += header.length + file.data.length;
    directorySize += entry.length;
  }
  const end = new Uint8Array(22),
    footer = new DataView(end.buffer);
  footer.setUint32(0, 0x06054b50, true);
  footer.setUint16(8, files.length, true);
  footer.setUint16(10, files.length, true);
  footer.setUint32(12, directorySize, true);
  footer.setUint32(16, offset, true);
  return new Blob([...parts, ...central, end], { type: "application/zip" });
}
