import { test, expect } from "vitest";
import { wind, stations } from "../src/features/sky/winding";
import { fold, corners } from "../src/features/sky/paper";
test("rolling folds leave the long tail stationary until the last tuck", () => {
  const start = fold(0);
  for (const t of [0.12, 0.33, 0.55, 0.75]) {
    const points = fold(t);
    expect(points.slice(-3)).toEqual(start.slice(-3));
  }
});
test("paper hinges preserve all triangle lengths and wind around exactly five corners", () => {
  const original = fold(0);
  for (const t of [0.07, 0.32, 0.61, 0.94, 1]) {
    const points = fold(t);
    for (let i = 0; i < points.length - 2; i++)
      for (const offset of [1, 2]) {
        const length = (ps: number[][]) =>
          Math.hypot(...ps[i].map((n, j) => n - ps[i + offset][j]));
        expect(length(points)).toBeCloseTo(length(original), 6);
      }
  }
  const corners = fold(1).slice(1, -1);
  for (const [i, p] of corners.entries())
    for (let j = 0; j < 3; j++) expect(p[j]).toBeCloseTo(corners[i % 5][j], 6);
  expect(new Set(corners.slice(0, 5).map((p) => p[0].toFixed(3))).size).toBe(5);
});

test("thread a short tip, follow the winding edge, and tuck into the packet", () => {
  const start = wind(0, corners),
    tip = wind(0.07, corners);
  expect(tip[0][0][2]).toBeGreaterThan(0.3);
  expect(tip.at(-1)).toEqual(start.at(-1));
  const loop = wind(0.245, corners);
  const heights = loop.slice(0, 31).map(([a, b]) => (a[2] + b[2]) / 2);
  expect(Math.max(...heights)).toBeGreaterThan(0.25);
  expect(Math.min(...heights)).toBeLessThan(-0.08);
  const a = wind(0.46, corners),
    b = wind(0.57, corners);
  expect(a[stations.indexOf(0.44)]).toEqual(b[stations.indexOf(0.44)]);
  expect(a.at(-1)).not.toEqual(b.at(-1));
  const flat = wind(0.82, corners);
  expect(flat.at(-1)![0][2]).toBeLessThan(0);
  for (const section of flat)
    for (const [x, y] of section)
      expect(Math.hypot(x, y)).toBeLessThanOrEqual(1.001);
});

test("both frames preserve panel edges and diagonals through the entire wrap", () => {
  for (const follow of [true, false]) {
    function distances(t: number) {
      const rails = wind(t, corners, follow);
      return rails.slice(1).flatMap((rail, i) => {
        const vertices = [...rails[i], ...rail];
        return vertices.flatMap((a, j) =>
          vertices
            .slice(j + 1)
            .map((b) => Math.hypot(...a.map((x, k) => x - b[k]))),
        );
      });
    }
    const flat = distances(0);
    for (let frame = 1; frame <= 180; frame++) {
      const delta = distances(frame / 180).map((d, k) => Math.abs(d - flat[k]));
      expect(Math.max(...delta)).toBeLessThan(1e-8);
    }
  }
});

test("the wound perimeter coincides with the five corners before pressing", () => {
  const angle = (3 * Math.PI) / 5;
  const edges = wind(0.81, corners, true).slice(1, -1).flat();
  for (const [x, y, z] of edges) {
    const a = x * Math.cos(angle) - y * Math.sin(angle),
      b = x * Math.sin(angle) + y * Math.cos(angle);
    expect(
      Math.min(...corners.map(([X, Y]) => Math.hypot(X - a, Y - b, z))),
    ).toBeLessThan(1e-7);
  }
});
