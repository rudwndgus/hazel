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

// Reuse the same material palette for the room, foreground cutouts and bedding.
// The character, animated screens and light overlays stay in full color.
const monochrome = new Map<string, HTMLCanvasElement>();
export async function interior(name: string, avatar: number) {
  const image = await load(name);
  if (avatar === 1 || name === "train") return image;
  const cached = monochrome.get(name);
  if (cached) return cached;
  const layer = document.createElement("canvas");
  layer.width = image.width;
  layer.height = image.height;
  const ctx = layer.getContext("2d")!;
  ctx.drawImage(image, 0, 0);
  const pixels = ctx.getImageData(0, 0, image.width, image.height);
  const d = pixels.data;
  for (let i = 0; i < d.length; i += 4) {
    if (!d[i + 3]) continue;
    const r = d[i],
      g = d[i + 1],
      b = d[i + 2];
    const luma = (54 * r + 183 * g + 19 * b) / 256;
    // Deep graphite furniture, silver midtones, porcelain walls and warm bulbs.
    const x = Math.max(0, Math.min(1, (luma - 24) / 224));
    const level = 14 + 232 * x * x * (3 - 2 * x);
    const light = Math.max(
      0,
      Math.min(1, (r - 231) / 24, (g - 150) / 45, (g - b) / 36),
    );
    const cool = (1 - x) * 4;
    d[i] = level - cool + light * 18;
    d[i + 1] = level - light * 4;
    d[i + 2] = level + cool - light * 36;
  }
  ctx.putImageData(pixels, 0, 0);
  monochrome.set(name, layer);
  return layer;
}
