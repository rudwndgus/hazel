import { it, expect } from "vitest";
import sharp from "sharp";
import { imageFormat, stripColorProfile } from "../worker/src/image-format";
import { readBounded } from "../worker/src/memories";
import { zipFiles } from "../src/lib/backup";
it("accepts compressed static photos and rejects metadata and oversized dimensions", async () => {
  const image = sharp({
    create: { width: 120, height: 200, channels: 3, background: "#ccd5b8" },
  });
  const webp = await image.clone().webp().toBuffer();
  const jpeg = await image.clone().jpeg().toBuffer();
  expect(imageFormat(webp)).toEqual({
    width: 120,
    height: 200,
    mime: "image/webp",
  });
  expect(imageFormat(jpeg)).toEqual({
    width: 120,
    height: 200,
    mime: "image/jpeg",
  });
  expect(() => imageFormat(webp.subarray(0, 20))).toThrow();
  const tagged = await image
    .clone()
    .withMetadata({ orientation: 6 })
    .jpeg()
    .toBuffer();
  expect(() => imageFormat(stripColorProfile(tagged))).toThrow();
  const huge = await image.clone().resize(1400, 1400).webp().toBuffer();
  expect(() => imageFormat(huge)).toThrow();
});
it("limits the streamed request even in the absence of Content-Length", async () => {
  const req = new Request("https://hazel.test", {
    method: "POST",
    body: new Uint8Array(100),
  });
  await expect(readBounded(req, 99)).rejects.toMatchObject({ status: 413 });
});
it("writes a ZIP directory with paths and matching CRC for backup", async () => {
  const data = new Uint8Array(
    await zipFiles([
      { name: "hazel.json", data: new TextEncoder().encode("123456789") },
    ]).arrayBuffer(),
  );
  const view = new DataView(data.buffer);
  expect(view.getUint32(0, true)).toBe(0x04034b50);
  expect(view.getUint32(14, true)).toBe(0xcbf43926);
  const directory = view.getUint32(data.length - 6, true);
  expect(view.getUint32(directory, true)).toBe(0x02014b50);
  expect(
    new TextDecoder().decode(data.subarray(directory + 46, data.length - 22)),
  ).toBe("hazel.json");
});

it("accepts browser-encoded WebP and JPEG after removing color profiles", async () => {
  const input = sharp({
    create: { width: 120, height: 50, channels: 3, background: "#91a271" },
  });
  for (const kind of ["webp", "jpeg"] as const) {
    const photo = await input
      .clone()
      .withIccProfile("srgb")
      .toFormat(kind)
      .toBuffer();
    const clean = stripColorProfile(new Uint8Array(photo));
    expect(clean.byteLength).toBeLessThan(photo.byteLength);
    expect(imageFormat(clean)).toEqual({
      mime: "image/" + kind,
      width: 120,
      height: 50,
    });
    expect((await sharp(clean).metadata()).icc).toBeUndefined();
  }
});

import { cleanCanvasJpeg } from "../src/lib/cleanCanvasJpeg";
it("normalizes JPEG canvas metadata and marker padding without changing pixels", async () => {
  const jpeg = await sharp({
    create: { width: 60, height: 80, channels: 3, background: "#bed" },
  })
    .withMetadata({ orientation: 1 })
    .jpeg()
    .toBuffer();
  const padded = Buffer.concat([
    jpeg.subarray(0, 2),
    Buffer.from([255, 254, 0, 5, 71, 80, 83, 255]),
    jpeg.subarray(2),
  ]);
  expect(() => imageFormat(stripColorProfile(padded))).toThrow();
  const clean = cleanCanvasJpeg(padded);
  expect(imageFormat(clean)).toEqual({
    width: 60,
    height: 80,
    mime: "image/jpeg",
  });
  expect(Buffer.from(clean).includes("GPS")).toBe(false);
  const metadata = await sharp(clean).metadata();
  expect(metadata.exif).toBeUndefined();
  expect(metadata.icc).toBeUndefined();
  expect(await sharp(clean).raw().toBuffer()).toEqual(
    await sharp(jpeg).raw().toBuffer(),
  );
  expect(() => imageFormat(cleanCanvasJpeg(jpeg.subarray(0, 50)))).toThrow();
});
