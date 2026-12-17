// A material coordinate runs from the short tip (0) to the free end (1).
// Each section spans the strip. Both rails carry their own projected depth.
export type Point = [number, number, number];
type Section = [Point, Point];
const { cos, sin, PI } = Math;
const ramp = (v: number) => Math.min(1, Math.max(0, v));
const smooth = (x: number) => ramp(x) ** 2 * (3 - 2 * ramp(x));
const span = (t: number, a: number, b: number) => smooth((t - a) / (b - a));
function blend(a: Point, b: Point, f: number): Point {
  return [
    a[0] + (b[0] - a[0]) * f,
    a[1] + (b[1] - a[1]) * f,
    a[2] + (b[2] - a[2]) * f,
  ];
}
function cross(a: Section, b: Section, f: number): Section {
  return [blend(a[0], b[0], f), blend(a[1], b[1], f)];
}
function section(
  x: number,
  y: number,
  z: number,
  angle: number,
  half: number,
  bank = 0,
): Section {
  const dx = sin(angle) * half * cos(bank),
    dy = cos(angle) * half * cos(bank),
    dz = half * sin(bank);
  return [
    [x + dx, y - dy, z - dz],
    [x - dx, y + dy, z + dz],
  ];
}
export const passes = [0.44, 0.6, 0.745, 0.903, 1];
const beats = [
  [0.354, 0.505],
  [0.475, 0.61],
  [0.58, 0.71],
  [0.696, 0.797],
];
const arc = (PI * 2) / 5;
// The crossing has an under-pass, a raised bight, then a short tip emerging through it.
const loop: Point[] = [
  [-1.34, 0.44, 0.43],
  [-0.64, 0.2, 0.47],
  [0.12, -0.16, 0.37],
  [0.48, -0.67, 0.13],
  [0.06, -1.02, -0.04],
  [-0.68, -0.92, -0.16],
  [-1.01, -0.36, -0.12],
  [-0.86, 0.35, -0.14],
  [-0.24, 0.6, -0.18],
  [0.48, 0.33, -0.11],
  [0.772, -0.25, 0],
];
function curve(u: number): Point {
  const v = ramp(u) * (loop.length - 1),
    i = Math.min(loop.length - 2, Math.floor(v)),
    f = v - i;
  const a = loop[Math.max(i - 1, 0)],
    b = loop[i],
    c = loop[i + 1],
    d = loop[Math.min(i + 2, loop.length - 1)];
  return b.map(
    (n, j) =>
      n +
      0.5 *
        f *
        (c[j] -
          a[j] +
          f *
            (2 * a[j] -
              5 * n +
              4 * c[j] -
              d[j] +
              f * (3 * (n - c[j]) + d[j] - a[j]))),
  ) as Point;
}
export const stations = [
  ...Array.from({ length: 33 }, (_, i) => (0.44 * i) / 32),
  ...passes
    .slice(1)
    .flatMap((end, i) =>
      Array.from(
        { length: 8 },
        (_, j) => passes[i] + ((end - passes[i]) * (j + 1)) / 8,
      ),
    ),
];
export function wind(t: number, corners: Point[]) {
  const bend = span(t, 0, 0.105),
    tie = span(t, 0.076, 0.258),
    tight = span(t, 0.226, 0.366),
    tuck = span(t, 0.31, 0.393);
  const edge = (i: number): Section => {
    const n = (3 + 2 * i + 20) % 5;
    const a = corners[n],
      b = corners[(n + 1) % 5];
    return i % 2 ? [b, a] : [a, b];
  };
  function knot(u: number): Section {
    const along = u / 0.44;
    const tip = Math.max(0, 0.074 - u) * 9;
    const start = section(
      (u - 0.36) * 9 + tip * (1 - cos(bend * 1.77)),
      -tip * sin(bend * 1.35),
      tip * sin(bend * 1.7),
      u < 0.074 ? bend * 0.83 * (1 - span(u, 0.01, 0.074)) : 0,
      0.58,
    );
    const a = curve(along - 0.008),
      b = curve(along + 0.008),
      q = curve(along);
    const loose = section(
      ...q,
      Math.atan2(b[1] - a[1], b[0] - a[0]),
      0.375,
      0.44 * sin(along * PI * 3),
    );
    // Keep a short tab outside the knot until its last crease is pressed in.
    const k = Math.max(0, (along - 0.145) / 0.855) * 6,
      i = Math.min(5, Math.floor(k));
    let target = cross(edge(i - 6), edge(i - 5), k - i);
    if (along < 0.145) {
      const length = (1 - along / 0.145) * 0.86;
      target = target.map(([x, y, z]) => [
        x + length * cos(PI * tuck + 3.456),
        y + length * sin(PI * tuck + 3.456),
        z + length * sin(PI * tuck),
      ]) as Section;
    }
    return cross(cross(start, loose, tie), target, tight);
  }
  function tail(u: number): Section {
    let pair = knot(0.44);
    // The root turns first. Carry its displacement downstream, delaying bend and twist
    // along the remaining paper, so the free end follows instead of snapping around.
    for (let i = 0; i < 4 && u > passes[i]; i++) {
      const len = passes[i + 1] - passes[i],
        v = Math.min(1, (u - passes[i]) / len);
      const [a, b] = beats[i];
      const travel = span(t, a, b),
        delayed = span(t, a + 0.015 * v, b + 0.015 * v);
      const lag = travel - delayed;
      const pressed =
        i < 3
          ? cross(edge(i), edge(i + 1), v)
          : cross(edge(3), edge(4), 0.79 * v);
      const moving = sin(PI * delayed);
      const end = passes[i] + v * len;
      // Integrate the free tail from its previous crease. Far sections turn later.
      const heading = (distance: number) =>
        -0.314 * tight +
        beats.slice(0, 3).reduce((sum, [start, stop], j) => {
          const delay = Math.max(0, distance - passes[j]) * 0.19;
          return sum + span(t, start + delay, stop + delay) * arc * 2;
        }, 0);
      const widthAngle = (distance: number) =>
        heading(distance) -
        PI *
          beats.slice(0, 3).reduce((turn, [start, stop], j) => {
            const delay = Math.max(0, distance - passes[j]) * 0.19;
            return turn + span(t, start + delay, stop + delay);
          }, 0);
      const dir = heading((end + passes[i]) / 2);
      const ripple = sin(15 * end - 17 * t) * span(t, 0.12, 0.34);
      const reach =
        len * v * 8.9 * (1 - 0.415 * span(t, 0.07, 0.26) + 0.05 * ripple);
      const center = blend(pair[0], pair[1], 0.5);
      const free = section(
        center[0] + reach * cos(dir),
        center[1] + reach * (sin(dir) + 0.12 * ripple),
        center[2] + 0.22 * reach * tight,
        widthAngle(end),
        0.58,
        0.26 * ripple,
      );
      const base = section(
        ...center,
        widthAngle(passes[i]),
        0.58,
        0.26 * ripple,
      );
      for (let side = 0; side < 2; side++)
        for (let j = 0; j < 3; j++)
          free[side][j] += (pair[side][j] - base[side][j]) * (1 - v);
      const lifted = cross(free, pressed, delayed);
      for (const p of lifted) {
        p[2] += moving * v * 0.85;
        p[1] -= moving * 0.28 * v;
        p[0] += lag * 0.35 * v;
      }
      if (i === 3 && delayed > 0)
        for (const p of lifted) p[2] -= 0.22 * delayed * v;
      pair = lifted;
    }
    return pair;
  }
  return stations.map((u) => (u <= 0.44 ? knot(u) : tail(u)));
}
