import type { Person } from "../../types";
const cache = new Map<string, Promise<HTMLImageElement>>();
export function load(name: string) {
  let pending = cache.get(name);
  if (!pending) {
    const img = new Image();
    img.src = import.meta.env.BASE_URL + "assets/activities/" + name + ".webp";
    pending = img
      .decode()
      .then(() => img)
      .catch((error) => {
        cache.delete(name);
        throw error;
      });
    cache.set(name, pending);
  }
  return pending;
}
let recent: { key: string; sheet: HTMLCanvasElement }[] = [];
export async function avatar({ avatar, color }: Person) {
  const key = avatar + color,
    hit = recent.find((item) => item.key === key);
  if (hit) return hit.sheet;
  const img = await load(avatar === 1 ? "rose" : "fern");
  const sheet = document.createElement("canvas");
  sheet.width = img.width;
  sheet.height = img.height;
  const ctx = sheet.getContext("2d")!;
  ctx.drawImage(img, 0, 0);
  ctx.fillStyle = color;
  ctx.fillRect(0, 0, 1, 1);
  const pixels = ctx.getImageData(0, 0, img.width, img.height),
    d = pixels.data;
  const avg = Math.max(40, (d[0] + d[1] + d[2]) / 3);
  for (let i = 4; i < d.length; i += 4) {
    if (!d[i + 3]) continue;
    const [r, g, b] = [d[i], d[i + 1], d[i + 2]];
    if (g >= r - 12 && g > b * 1.24 && r < 203) {
      for (let j = 0; j < 3; j++) d[i + j] = d[j] * ((g * 1.17) / avg);
    } else if (avatar === 2 && r > g * 1.22 && r < 150 && b < g) {
      d[i] = r * 1.45;
      d[i + 1] = g * 1.55;
      d[i + 2] = b * 1.23;
    }
  }
  d[3] = 0;
  ctx.putImageData(pixels, 0, 0);
  recent = [{ key, sheet }, ...recent].slice(0, 2);
  return sheet;
}

// Coordinates follow the original 764 x 508 room drawings. Only selected
// furniture gets the lacquer finish. Reuse the layer for foreground cutouts.
const furniture: Record<string, string> = {
  office:
    "M316 240L500 292L560 267V326L500 349L455 332V284L357 257V292L316 305Z M561 135L601 129L666 155V350L561 325Z M50 291L191 257V312L51 356Z M688 252L734 228V356L688 381Z",
  home: "M369 173L486 210L526 195V247L483 267L462 257V215L401 194V234L369 238Z M611 150L641 143L705 165V298L611 301Z M599 373L675 343V386L599 417Z M688 254L733 230V358L688 381Z M54 300L136 280V329L54 357Z",
  gym: "M326 149L422 120V221L326 254Z M430 94L502 118V255L430 226Z M34 300L161 267V319L34 362Z M683 251L727 229V354L683 379Z",
};
const interiors = new Map<string, HTMLCanvasElement>();
export async function interior(name: string, avatar: number) {
  const image = await load(name);
  if (avatar === 1 || !furniture[name]) return image;
  const cached = interiors.get(name);
  if (cached) return cached;
  const layer = document.createElement("canvas");
  layer.width = image.width;
  layer.height = image.height;
  const ctx = layer.getContext("2d", { willReadFrequently: true })!;
  ctx.fill(new Path2D(furniture[name]));
  const mask = ctx.getImageData(0, 0, image.width, image.height).data;
  ctx.clearRect(0, 0, image.width, image.height);
  ctx.drawImage(image, 0, 0);
  const pixels = ctx.getImageData(0, 0, image.width, image.height);
  const d = pixels.data;
  for (let i = 0; i < d.length; i += 4) {
    const r = d[i],
      g = d[i + 1],
      b = d[i + 2];
    // Keep leaves, the view outside, screens, light sources and flowers.
    if (
      g >= r * 0.85 ||
      b > g ||
      (r > 232 && g - b > 52) ||
      (b > g - 6 && r - g > 40)
    )
      continue;
    const y = (54 * r + 183 * g + 19 * b) / 256;
    const m = mask[i + 3] / 255;
    const dark = Math.max(0, Math.min(1, (173 - y) / 40)) * m;
    const ivory = Math.max(0, Math.min(1, (y - 142) / 48));
    const charcoal = 9 + y * 0.43;
    const cream = Math.min(250, y * 0.85 + 59);
    for (let c = 0; c < 3; c++) {
      const oak = d[i + c] * 0.71 + 0.29 * y + [0, 4, 7][c];
      const base = oak * (1 - ivory) + (cream - 6 * c) * ivory;
      d[i + c] = base * (1 - dark) + (charcoal + 2 * c) * dark;
    }
  }
  ctx.putImageData(pixels, 0, 0);
  interiors.set(name, layer);
  return layer;
}
