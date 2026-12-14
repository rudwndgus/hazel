import { it, expect } from "vitest";
import { activities } from "../src/types";
import { camera, overview, scenes, frameAt } from "../src/features/room/scenes";
it("keeps every performing avatar in the focused viewport", () => {
  for (const activity of Object.keys(
    activities,
  ) as (keyof typeof activities)[]) {
    const {
      view,
      foot: [x, y, size],
    } = scenes[activity];
    const [cx, cy, z] = camera(overview, view, 1);
    expect(Math.abs(cx - x) + size * 0.5).toBeLessThanOrEqual(384 / z);
    expect(y).toBeLessThanOrEqual(cy + 256 / z);
    expect(
      y - (activity === "sleeping" ? size * 0.56 : size),
    ).toBeGreaterThanOrEqual(cy - 256 / z);
    expect(camera(view, overview, 1)).toEqual(overview);
  }
});
it("cycles through curl, squat and recovery frames", () => {
  expect(
    Array.from({ length: 13 }, (_, i) =>
      frameAt("exercising", (i + 0.01) / 2.6),
    ),
  ).toEqual([9, 21, 10, 10, 21, 9, 9, 22, 11, 11, 22, 9, 9]);
});
