import {
  wind,
  turn,
  strip,
  breadth,
  length,
  hinges,
  type Point,
} from "./winding";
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
    shade.addColorStop(1, "rgba(83,42,16," + 0.32 * p + ")");
    c.fillStyle = shade;
    c.fill();
  }
  // Keep the short tucked end in the same pocket when the rim lifts.
  c.save();
  c.beginPath();
  for (const i of [0, 2, 4]) c.lineTo(...project(ring[i]));
  c.clip();
  c.beginPath();
  c.moveTo(...project(ring[2]));
  for (const point of tuckedEdge)
    c.lineTo(...project([point[0], point[1], 0.28 * p]));
  c.strokeStyle = "#68411c40";
  c.lineWidth = 1.6;
  c.stroke();
  c.translate(0, -1.6);
  c.strokeStyle = "#fff6cd7a";
  c.stroke();
  c.restore();
  // The upper layer overlaps the pocket. Carry the crease with the rim as it puffs.
  c.beginPath();
  const top = project(ring[4]);
  c.moveTo(...top);
  c.lineTo(...project(ring[0]));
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
  c.strokeStyle = "rgba(255,243,205," + 0.6 * p + ")";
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
const headingAtRest = PI * 0.6;
const tuckedEdge = wind(1, corners, true)
  .at(-1)!
  .slice()
  .reverse()
  .map(([x, y]) => [
    x * cos(headingAtRest) - y * sin(headingAtRest),
    x * sin(headingAtRest) + y * cos(headingAtRest),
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
  const u = ease(t / 0.23),
    press = ease((t - 0.85) / 0.15);
  const a = hinges(t);
  const roll = (a[3] + a[4]) / PI;
  const heading =
    angle +
    u *
      (headingAtRest +
        0.105 * sin(PI * roll - 0.32) * (1 - ease((t - 0.66) / 0.14)));
  const scale = mix(
    tex.width / 2 / length,
    r * (0.73 + 0.27 * ease((t - 0.27) / 0.48)),
    u,
  );
  const sy = mix(tex.height / 2 / breadth, scale, u);
  const cx =
    (length / 2 - (unit + 4.5 * (unit + sin((2 * PI) / 5)))) * (1 - u) -
    u * (2 - roll) * (unit + sin((2 * PI) / 5)) * 0.56 -
    1.24 * sin(PI * ease(t / 0.33));
  const cy = (breadth / 2 - (breadth - cos(PI / 5))) * (1 - u);
  if (t >= 0.85) {
    star(c, s, x, y, r, angle, 0.16 * press, press);
    return;
  }
  const surface = wind(t, corners, true);
  c.save();
  c.translate(x, y - 10 * sin(PI * peel));
  c.rotate(heading + 0.045 * sin(PI * peel));
  const points = surface.map((rail) =>
    rail.map(
      ([X, Y, Z]) =>
        [(X - cx + 0.16 * Z) * scale, (Y - cy - 0.33 * Z) * sy] as [
          number,
          number,
        ],
    ),
  );
  const layers = strip.slice(1).map((_, i) => i);
  // Preserve layer order between coplanar faces, including at the end of a turn.
  for (let k = 1; k <= 5; k++) {
    if (a[k - 1] < PI / 2) break;
    const folded = layers.filter((i) => i < k).reverse(),
      rest = layers.filter((i) => i >= k);
    layers.splice(
      0,
      layers.length,
      ...(k === 2 ? [...folded, ...rest] : [...rest, ...folded]),
    );
  }
  // The closing flap passes beneath the outermost layer only.
  if (a[5] > 0) {
    layers.splice(layers.indexOf(6), 1);
    layers.splice(layers.length - 1, 0, 6);
  }
  for (const i of layers) {
    const [A, B] = points[i],
      [D, E] = points[i + 1];
    const [l, b] = strip[i],
      [d] = strip[i + 1];
    const X = (D[0] - A[0]) / (d[0] - l[0]),
      Y = (D[1] - A[1]) / (d[0] - l[0]);
    const U = (B[0] - A[0] - X * (b[0] - l[0])) / breadth,
      V = (B[1] - A[1] - Y * (b[0] - l[0])) / breadth;
    const det = (X * V - Y * U) / (scale * sy);
    c.save();
    c.beginPath();
    c.moveTo(...A);
    c.lineTo(...D);
    c.lineTo(...E);
    c.lineTo(...B);
    c.closePath();
    const ink = det > 0 && a[Math.min(i, 5)] < PI;
    c.fillStyle = ink ? "#f7e7c8" : paperColor(s);
    c.fill();
    c.strokeStyle = ink ? c.fillStyle : "#74452580";
    c.lineWidth = 0.95;
    c.stroke();
    c.clip();
    if (ink) {
      c.transform(X, Y, U, V, A[0] - X * l[0], A[1] - Y * l[0]);
      c.drawImage(tex, 0, 0, length, breadth);
    } else {
      c.fillStyle =
        "rgba(78,38,17," +
        (0.035 * (i % 3) + 0.18 * (1 - Math.min(1, Math.abs(det)))) +
        ")";
      c.fill();
    }
    c.restore();
  }
  c.restore();
}
