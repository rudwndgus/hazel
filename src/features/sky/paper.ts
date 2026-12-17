import type { Star } from "./skyStore";
export const clamp = (x: number) => Math.max(0, Math.min(1, x));
export const ease = (x: number) => clamp(x) ** 2 * (3 - 2 * clamp(x));
export const mix = (a: number, b: number, u: number) => a + (b - a) * u;
type P = [number, number, number];
type C = CanvasRenderingContext2D;
const { PI, cos, sin } = Math,
  unit = sin(PI / 5),
  H = 1 + cos(PI / 5),
  N = 18,
  W = unit * (N - 1);
const flat: P[] = Array.from({ length: N }, (_, i) => [
  i * unit,
  (i % 2) * H,
  0,
]);
flat.unshift([0, H, 0]);
flat.push([W, 0, 0]);
// Rodrigues rotation. All downstream vertices share the same hinge, including the two half-width tails.
function turn(p: P, a: P, b: P, angle: number): P {
  let x = b[0] - a[0],
    y = b[1] - a[1],
    z = b[2] - a[2],
    l = Math.hypot(x, y, z);
  x /= l;
  y /= l;
  z /= l;
  const u = p[0] - a[0],
    v = p[1] - a[1],
    w = p[2] - a[2],
    c = cos(angle),
    s = sin(angle),
    d = (x * u + y * v + z * w) * (1 - c);
  return [
    a[0] + u * c + (y * w - z * v) * s + x * d,
    a[1] + v * c + (z * u - x * w) * s + y * d,
    a[2] + w * c + (x * v - y * u) * s + z * d,
  ];
}
export function fold(t: number) {
  const points = flat.slice();
  // Tuck the leading short end under. Alternate the diagonal creases to wind around the five edges.
  points[0] = turn(points[0], points[1], points[2], PI * ease(t * 9));
  for (let i = 2; i < N; i++) {
    const f = ease((t * 17 - (i - 2)) / 1.7);
    if (!f) break;
    for (let j = i + 2; j < points.length; j++)
      points[j] = turn(
        points[j],
        points[i],
        points[i + 1],
        (i % 2 ? 1 : -1) * PI * f,
      );
  }
  return points;
}
export function paperColor(s: Star) {
  return s.done ? "#ffd78d" : s.color === "rose" ? "#eeb6aa" : "#c3d1aa";
}
const cache = new Map<string, HTMLCanvasElement>();
function grain(c: C, r: number) {
  c.save();
  c.clip();
  let a = 133;
  for (let i = 0; i < Math.min(1000, r * 6); i++) {
    a = (a * 16807) % 2147483647;
    const x = ((a % 2000) / 1000 - 1) * r;
    a = (a * 16807) % 2147483647;
    c.fillStyle = i % 2 ? "#54361e20" : "#fffae535";
    c.fillRect(x, ((a % 2000) / 1000 - 1) * r, 1.1, 0.65);
  }
  c.restore();
}
// The same five perimeter edges split at their midpoints. The rim draws in while the two caps rise.
function cap(c: C, color: string, p: number, tilt: number) {
  const ring: P[] = [];
  for (let i = 0; i < 10; i++) {
    const r = i % 2 ? mix(cos(PI / 5), 0.565, p) : 1,
      a = PI / 2 + (i * PI) / 5;
    ring.push([cos(a) * r, sin(a) * r, i % 2 ? 0.07 * p : 0]);
  }
  const project = ([x, y, z]: P): [number, number] => [
    (x * cos(tilt) + z * sin(tilt)) * 100,
    (y - z * 0.15) * 100,
  ];
  const crown = project([0, 0, p * 0.48]);
  function outline() {
    c.beginPath();
    for (let i = 0; i < 10; i++) {
      const a = project(ring[i]),
        b = project(ring[(i + 1) % 10]),
        d = project(ring[(i + 2) % 10]);
      const q = i % 2 ? 0.235 * p : 0.11 * p;
      c.lineTo(mix(b[0], a[0], q), mix(b[1], a[1], q));
      c.quadraticCurveTo(...b, mix(b[0], d[0], q), mix(b[1], d[1], q));
    }
    c.closePath();
  }
  c.save();
  c.translate(0, 4 * p);
  outline();
  c.fillStyle = "#926342";
  c.fill();
  c.restore();
  outline();
  c.fillStyle = color;
  c.fill();
  c.save();
  c.clip();
  for (let i = 0; i < 10; i++) {
    const a = project(ring[i]),
      b = project(ring[(i + 1) % 10]);
    c.beginPath();
    c.moveTo(...crown);
    c.lineTo(...a);
    c.lineTo(...b);
    c.closePath();
    const shade = c.createLinearGradient(
      ...crown,
      (a[0] + b[0]) / 2,
      (a[1] + b[1]) / 2,
    );
    const light = -(a[0] + b[0] * 0.45 + a[1] * 1.3 + b[1]) / 335;
    shade.addColorStop(0, "rgba(255,248,214," + 0.32 * p + ")");
    shade.addColorStop(
      0.7,
      light > 0
        ? "rgba(255,254,224," + light * 0.48 * p + ")"
        : "rgba(91,42,18," + -light * 0.48 * p + ")",
    );
    shade.addColorStop(1, "rgba(83,42,16," + (0.08 + 0.24 * p) + ")");
    c.fillStyle = shade;
    c.fill();
  }
  c.beginPath();
  c.moveTo(...project(ring[7]));
  c.quadraticCurveTo(-1, 22, ...project(ring[3]));
  c.strokeStyle = "#68411c40";
  c.lineWidth = 1.6;
  c.stroke();
  c.translate(0, -1.6);
  c.strokeStyle = "#fff6cd7a";
  c.stroke();
  outline();
  grain(c, 130);
  c.restore();
  outline();
  c.strokeStyle = "#fff3cd99";
  c.lineWidth = 1.5;
  c.stroke();
}
export function star(
  c: C,
  s: Star,
  x: number,
  y: number,
  r: number,
  a: number,
  tilt = 0.16,
  p = 1,
) {
  const color = paperColor(s);
  c.save();
  c.translate(x, y);
  c.rotate(a);
  c.scale(r / 100, r / 100);
  if (p === 1 && tilt === 0.16) {
    let sprite = cache.get(color);
    if (!sprite) {
      sprite = document.createElement("canvas");
      sprite.width = sprite.height = 448;
      const g = sprite.getContext("2d")!;
      g.translate(224, 224);
      g.scale(2, 2);
      cap(g, color, 1, 0.16);
      cache.set(color, sprite);
    }
    c.drawImage(sprite, -112, -112, 224, 224);
  } else cap(c, color, p, tilt);
  c.restore();
}
export function texture(text: string, w: number, h: number) {
  const el = document.createElement("canvas");
  el.width = w * 2;
  el.height = h * 2;
  const c = el.getContext("2d")!;
  c.scale(2, 2);
  c.fillStyle = "#f7e7c8";
  c.fillRect(0, 0, w, h);
  c.fillStyle = "#493123";
  c.font = "16px sans-serif";
  let line = "",
    y = 23;
  for (const ch of text) {
    if (c.measureText(line + ch).width > w - 26 || ch === "\n") {
      c.fillText(line, 13, y);
      line = "";
      y += 22;
    }
    if (ch !== "\n") line += ch;
  }
  c.fillText(line, 13, y);
  return el;
}
export function ribbon(
  c: C,
  s: Star,
  tex: HTMLCanvasElement,
  t: number,
  x: number,
  y: number,
  r: number,
  angle: number,
) {
  const f = ease(t / 0.78),
    p = ease((t - 0.79) / 0.19);
  if (t >= 0.78) {
    star(
      c,
      s,
      x,
      y,
      r,
      angle,
      0.16 * ease((t - 0.79) * 5) + sin(PI * p) * 0.4,
      p,
    );
    return;
  }
  const pts = fold(f);
  const min = Math.min(...pts.map((v) => v[0])),
    max = Math.max(...pts.map((v) => v[0]));
  const zoom = mix(tex.width / 2 / W, r, ease((f - 0.48) / 0.52));
  const sx = Math.min(
      zoom,
      tex.width / 2 / Math.max(2, max - min),
      (c.canvas.clientHeight * 0.76) /
        Math.max(1, ...pts.map((v) => Math.abs(v[1] - 0.87) * 2)),
    ),
    sy = mix(tex.height / 2 / H, sx, ease(f * 3));
  c.save();
  c.translate(x, y);
  c.rotate(angle);
  const q = pts.map(
    ([a, b, z]) =>
      [
        (a - (min + max) / 2) * sx + z * sx * 0.13,
        (b - mix(H / 2, cos(PI / 5), f)) * sy - z * sy * 0.22,
        z,
      ] as P,
  );
  const uv = flat.map(([a, b]) => [(a / W) * tex.width, (b / H) * tex.height]);
  for (let i = 0; i < q.length - 2; i++) {
    const [a, b, d] = q.slice(i, i + 3);
    // Slide the free end beneath the last diagonal rather than painting it on top.
    if (i === N - 1 && f > 0.95) {
      const u = ease((f - 0.95) / 0.05);
      d[0] = mix(d[0], (a[0] + b[0]) / 2, u);
      d[1] = mix(d[1], (a[1] + b[1]) / 2, u);
    }
    c.save();
    c.beginPath();
    c.moveTo(a[0], a[1]);
    c.lineTo(b[0], b[1]);
    c.lineTo(d[0], d[1]);
    c.closePath();
    const [u, v, l] = uv.slice(i, i + 3),
      j = v[0] - u[0],
      k = v[1] - u[1],
      m = l[0] - u[0],
      n = l[1] - u[1],
      det = j * n - k * m;
    const coef = (h: number) => [
      ((b[h] - a[h]) * n - (d[h] - a[h]) * k) / det,
      ((d[h] - a[h]) * j - (b[h] - a[h]) * m) / det,
    ];
    const [A, B] = coef(0),
      [D, E] = coef(1);
    const wrapped = f * 17 > i - 0.2 && f > 0.045;
    c.fillStyle = wrapped ? paperColor(s) : "#f7e7c8";
    c.fill();
    c.strokeStyle = wrapped ? "#70432940" : "#f7e7c8";
    c.lineWidth = 1;
    c.stroke();
    if (!wrapped && A * E - B * D > 0) {
      c.clip();
      c.transform(
        A,
        D,
        B,
        E,
        a[0] - A * u[0] - B * u[1],
        a[1] - D * u[0] - E * u[1],
      );
      c.drawImage(tex, 0, 0);
    } else {
      c.fillStyle =
        "rgba(72,38,20," +
        (0.04 + Math.min(0.32, Math.abs(d[2] - a[2]) * 0.14)) +
        ")";
      c.fill();
    }
    c.restore();
  }
  c.restore();
}
