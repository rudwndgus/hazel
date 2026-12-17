import { test, expect } from "vitest";
import { fold } from "../src/features/sky/paper";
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
