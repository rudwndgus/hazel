import { wind, stations, type Point } from "./winding";
import type { Star } from "./skyStore";
export const clamp = (x: number) => Math.max(0, Math.min(1, x));
export const ease = (x: number) => clamp(x) ** 2 * (3 - 2 * clamp(x));
export const mix = (a: number, b: number, u: number) => a + (b - a) * u;
type P = [number, number, number];
type C = CanvasRenderingContext2D;
const { PI, cos, sin } = Math,
  unit = sin(PI / 5),
  H = 1 + cos(PI / 5),
  N = 13,
  W = unit * (N - 1);
const flat: P[] = Array.from({ length: N }, (_, i) => [
  i * unit,
  (i % 2) * H,
  0,
]);
flat.unshift([0, H, 0]);
flat.push([W, H, 0]);
// Static crease net. Solve its five corners once; the animated surface is driven by wind().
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
  // The unwrapped lettering stays still relative to the strip. Only the
  // leading packet rolls over each diagonal. Finish with the free end.
  const progress = t * (N - 1 + 0.35);
  for (let i = 1; i < N - 1; i++) {
    const f = ease((progress - i + 1) / 1.35);
    if (!f) break;
    for (let j = 0; j < i; j++)
      points[j] = turn(
        points[j],
        points[i],
        points[i + 1],
        (i % 2 ? 1 : -1) * PI * f,
      );
  }
  points[N + 1] = turn(
    points[N + 1],
    points[N - 1],
    points[N],
    PI * ease((progress - N + 2) / 1.35),
  );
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
    const press = ease((p - ((i + 3) % 10) * 0.028) / 0.78);
    const r = i % 2 ? mix(cos(PI / 5), 0.565, press) : 1,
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
  // The upper layer overlaps the pocket. Carry the crease with the rim as it puffs.
  c.beginPath();
  const top = project(ring[5]);
  c.moveTo(...top);
  c.lineTo(...project(ring[8]));
  c.lineWidth = 1.8;
  c.strokeStyle = "rgba(94,53,27," + (0.32 - 0.18 * p) + ")";
  c.stroke();
  c.translate(0, -1.7);
  c.strokeStyle = "rgba(255,249,220,.38)";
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
const net = fold(1);
export const corners: Point[] = [2, 4, 1, 3, 5].map((i) => [
  net[i][0] - W + unit,
  net[i][1] - cos(PI / 5),
  0,
]);
export function ribbon(
  c: C,
  s: Star,
  tex: HTMLCanvasElement,
  t: number,
  x: number,
  y: number,
  r: number,
  angle: number,
  peel = 1,
) {
  const focus = ease(t / 0.27),
    wrap = ease((t - 0.34) / 0.36),
    release = ease((t - 0.79) / 0.21);
  const camera = mix(0.92, 1.12, wrap) - 0.12 * release;
  const radius = r * camera;
  const cx = x + focus * mix(-r * 1.36, 0, ease((t - 0.355) / 0.19));
  const theta = angle - 0.12 * sin(PI * wrap) + 0.09 * sin(2 * PI * wrap);
  const press = ease((t - 0.855) / 0.145);
  // The crease net is the neutral surface for both the wrapped packet and its raised crown.
  if (t >= 0.815) {
    star(
      c,
      s,
      cx,
      y,
      radius,
      theta,
      0.16 * press + 0.08 * sin(PI * press),
      press,
    );
    return;
  }
  const surface = wind(t, corners);
  const faces: {
    a: P;
    b: P;
    d: P;
    u: number[];
    v: number[];
    l: number[];
    depth: number;
    index: number;
  }[] = [];
  const screen = surface.map((section, i) =>
    section.map(([a, b, z], j) => {
      const u = stations[i],
        bend = sin(PI * clamp(peel * 1.7 - (1 - u) * 0.7));
      return [
        mix(
          ((a - 1.232) * tex.width) / 2 / 8.944,
          (a + 0.05 * z) * radius,
          focus,
        ),
        mix((b * tex.height) / 2 / 1.16, (b - 0.42 * z) * radius, focus) -
          bend * 16,
        z,
      ] as P;
    }),
  );
  c.save();
  c.translate(cx, y);
  c.rotate(theta);
  // Once the knot lies flat, the same five edges support the remaining face passes.
  if (t >= 0.366)
    star(c, s, 0, 0, radius, 0, 0.16 * press + 0.08 * sin(PI * press), press);
  for (let i = 0; i < stations.length - 1; i++) {
    const u = stations[i],
      v = stations[i + 1];
    if (u < 0.44 && t >= 0.393) continue;
    if (
      u >= 0.44 &&
      u < 0.903 &&
      t >= [0.52, 0.625, 0.725][u < 0.6 ? 0 : u < 0.745 ? 1 : 2]
    )
      continue;

    const [a, b] = screen[i],
      [d, e] = screen[i + 1];
    const left = u * tex.width,
      right = v * tex.width;
    const depth = (a[2] + b[2] + d[2] + e[2]) * 0.25;
    faces.push(
      {
        a,
        b,
        d,
        u: [left, 0],
        v: [left, tex.height],
        l: [right, 0],
        depth,
        index: u,
      },
      {
        a: d,
        b,
        d: e,
        u: [right, 0],
        v: [left, tex.height],
        l: [right, tex.height],
        depth,
        index: u,
      },
    );
  }
  faces.sort((a, b) => a.depth - b.depth);
  for (const { a, b, d, u, v, l, index, depth } of faces) {
    c.save();
    c.beginPath();
    c.moveTo(a[0], a[1]);
    c.lineTo(b[0], b[1]);
    c.lineTo(d[0], d[1]);
    c.closePath();
    const j = v[0] - u[0],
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
    // The last tab goes under the diagonal pocket, starting with its free tip.
    if (index >= 0.903 && t > 0.748) {
      const insert = ease((t - 0.748) / 0.062);
      const edge = radius * mix(-1, 1, insert);
      c.beginPath();
      c.moveTo(-radius * 2, edge - radius * 0.4);
      c.lineTo(radius * 2, edge + radius * 0.4);
      c.lineTo(radius * 2, radius * 2);
      c.lineTo(-radius * 2, radius * 2);
      c.closePath();
      c.clip();
      c.beginPath();
      c.moveTo(a[0], a[1]);
      c.lineTo(b[0], b[1]);
      c.lineTo(d[0], d[1]);
      c.closePath();
    }
    const wrapped =
      A * E - B * D <= 0 ||
      (index < 0.44
        ? t > 0.246 + (0.098 * index) / 0.44
        : t > 0.408 + (index - 0.44) * 0.71);
    if (Math.abs(A * E - B * D) < 0.00001) {
      c.restore();
      continue;
    }
    c.fillStyle = wrapped ? paperColor(s) : "#f7e7c8";
    c.fill();
    c.strokeStyle = c.fillStyle;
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
        "rgba(72,38,20," + Math.min(0.16, Math.abs(depth) * 0.16) + ")";
      c.fill();
    }
    c.restore();
  }
  c.restore();
}
