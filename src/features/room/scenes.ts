import type { Activity } from "../../types";
export type View = [number, number, number];
export const overview: View = [384, 256, 1];
type Scene = {
  room: "home" | "office" | "gym" | "train";
  view: View;
  foot: View;
  frames: number[];
  fps: number;
};
export const atlas = {
  cell: 240,
  columns: 4,
  rows: 6,
  layers: [
    "room",
    "window",
    "screen",
    "shadow",
    "avatar",
    "furniture",
    "props",
    "light",
  ],
};
export const scenes: Record<Activity, Scene> = {
  idle: {
    room: "home",
    view: overview,
    foot: [392, 373, 125],
    frames: [0, 12],
    fps: 1,
  },
  sleeping: {
    room: "home",
    view: [223, 250, 2.55],
    foot: [222, 294, 151],
    frames: [3],
    fps: 1,
  },
  working: {
    room: "office",
    view: [421, 227, 2.72],
    foot: [408, 291, 117],
    frames: [1, 13],
    fps: 6,
  },
  studying: {
    room: "home",
    view: [445, 184, 2.97],
    foot: [444, 229, 106],
    frames: [6, 18],
    fps: 1,
  },
  exercising: {
    room: "gym",
    view: [375, 277, 2.43],
    foot: [370, 337, 140],
    frames: [9, 21, 10, 10, 21, 9, 9, 22, 11, 11, 22, 9],
    fps: 2.6,
  },
  playing: {
    room: "home",
    view: [569, 261, 2.38],
    foot: [535, 282, 112],
    frames: [5, 17],
    fps: 3,
  },
  relaxing: {
    room: "home",
    view: [533, 225, 2.85],
    foot: [528, 279, 110],
    frames: [4, 16],
    fps: 1,
  },
  eating: {
    room: "home",
    view: [166, 353, 2.65],
    foot: [137, 395, 118],
    frames: [2, 14, 16],
    fps: 1,
  },
  missing: {
    room: "home",
    view: [304, 169, 2.3],
    foot: [318, 252, 128],
    frames: [7, 19],
    fps: 1,
  },
  commuting: {
    room: "train",
    view: [384, 253, 1.48],
    foot: [371, 366, 218],
    frames: [4, 16],
    fps: 1,
  },
  away: {
    room: "home",
    view: [638, 325, 2],
    foot: [709, 373, 113],
    frames: [8, 20],
    fps: 6,
  },
};
export function mix(a: number, b: number, t: number) {
  return a + (b - a) * t;
}
export function ease(t: number) {
  const x = Math.max(0, Math.min(1, t));
  return x * x * (3 - 2 * x);
}
export function camera(from: View, to: View, progress: number): View {
  const t = ease(progress),
    zoom = mix(from[2], to[2], t);
  const bound = (i: 0 | 1, size: number) =>
    Math.max(
      size / zoom,
      Math.min(size * 2 - size / zoom, mix(from[i], to[i], t)),
    );
  return [bound(0, 384), bound(1, 256), zoom];
}
export function frameAt(activity: Activity, t: number) {
  const { frames, fps } = scenes[activity];
  switch (activity) {
    case "idle":
      return t % 4.3 > 4.12 ? 12 : 0;
    case "relaxing":
    case "commuting":
      return t % 6 > 4.65 ? 16 : 4;
    case "eating":
      return t % 10.4 > 9.12 ? 16 : t % 2.6 > 1.1 ? 14 : 2;
    case "studying":
      return t % 5 > 4.25 ? 18 : 6;
    case "working":
      return t % 5 > 4 ? 13 : frames[Math.floor(t * fps) % 2];
    case "missing":
      return t % 7 > 4 ? 19 : 7;
    default:
      return frames[Math.floor(t * fps) % frames.length];
  }
}
