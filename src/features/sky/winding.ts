export type Point = [number, number, number];
type P = Point;
const { sin, cos, PI } = Math;
export function turn(p: P, a: P, b: P, angle: number): P {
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

// Opposite parallel rails of the unfolded strip. The long rail spans a
// pentagon diagonal, the short one a side. Each crease is a perimeter edge.
const side = 2 * sin(PI / 5),
  diagonal = 2 * sin((2 * PI) / 5),
  stride = (side + diagonal) / 2,
  skew = (diagonal - side) / 4,
  lead = side / 2;
export const breadth = side * cos(PI / 10),
  length = lead + 5 * stride + 0.78;
type Rail = [P, P];
export const strip: Rail[] = Array.from({ length: 8 }, (_, i) => {
  const x = i === 0 ? 0 : i === 7 ? length : lead + (i - 1) * stride;
  const dx = i === 0 || i === 7 ? 0 : i % 2 ? -skew : skew;
  return [
    [x + dx, 0, 0],
    [x - dx, breadth, 0],
  ];
});
// Material landmarks: tip, crossing, base, two wraps, pocket and end.
export const stations = [0, 0.07, 0.24, 0.44, 0.59, 0.75, 0.91, 1];
export function hinges(t: number) {
  return [
    [0, 0.143],
    [0.108, 0.302],
    [0.201, 0.373],
    [0.38, 0.563],
    [0.565, 0.724],
    [0.726, 0.81],
  ].map(([start, end]) => {
    const u = Math.min(1, Math.max(0, (t - start) / (end - start)));
    return PI * u * u * (3 - 2 * u);
  });
}
export function wind(t: number, corners: Point[], followTail = false) {
  const angles = hinges(t);
  const surface = strip.map(([a, b]): Rail => [a, b]);
  function hinge(i: number, tip: boolean, angle: number) {
    const [a, b] = surface[i];
    for (let j = tip ? 0 : i + 1; j < (tip ? i : surface.length); j++)
      surface[j] = surface[j].map((p) => turn(p, a, b, angle)) as Rail;
  }
  // Opposing rotations thread the leading end behind the crossing.
  hinge(1, true, angles[0]);
  hinge(2, true, -angles[1]);
  hinge(3, true, angles[2]);
  // Two equivalent frames: hold the knot for inspection, or track the
  // straight free end with the camera while the bundle rolls towards it.
  for (const i of [4, 5])
    hinge(i, followTail, angles[i - 1] * (followTail ? 1 : -1));
  hinge(6, false, angles[5]);
  const center = lead + (followTail ? 4.5 : 2.5) * stride;
  const cy = breadth + Math.min(...corners.map((p) => p[1]));
  return surface.map(
    (rail) => rail.map(([x, y, z]): P => [x - center, y - cy, z]) as Rail,
  );
}
