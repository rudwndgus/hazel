import type { Activity } from "../../types";
type Point = { x: number; y: number };
export const anchors: Record<Activity, Point> = {
  idle: { x: 196, y: 176 },
  eating: { x: 103, y: 194 },
  working: { x: 200, y: 115 },
  sleeping: { x: 95, y: 125 },
  relaxing: { x: 257, y: 129 },
  playing: { x: 262, y: 137 },
  exercising: { x: 195, y: 186 },
  studying: { x: 200, y: 115 },
  away: { x: 354, y: 184 },
  commuting: { x: 354, y: 184 },
  missing: { x: 153, y: 108 },
};
const nodes: Record<string, Point> = {
  center: { x: 196, y: 176 },
  north: { x: 176, y: 130 },
  east: { x: 283, y: 169 },
  south: { x: 151, y: 206 },
  door: { x: 329, y: 193 },
  table: { x: 111, y: 211 },
  bed: { x: 155, y: 142 },
  desk: { x: 200, y: 125 },
  sofa: { x: 257, y: 147 },
  window: { x: 159, y: 118 },
};
const edges = [
  ["center", "north"],
  ["center", "east"],
  ["center", "south"],
  ["south", "table"],
  ["north", "bed"],
  ["north", "desk"],
  ["north", "window"],
  ["east", "sofa"],
  ["east", "door"],
];
const entry: Record<Activity, string> = {
  idle: "center",
  eating: "table",
  working: "desk",
  sleeping: "bed",
  relaxing: "sofa",
  playing: "sofa",
  exercising: "center",
  studying: "desk",
  away: "door",
  commuting: "door",
  missing: "window",
};
export function route(from: Activity, to: Activity): Point[] {
  const source = entry[from],
    target = entry[to];
  const queue = [[source]];
  const visited = new Set([source]);
  while (queue.length) {
    const path = queue.shift()!;
    const last = path.at(-1)!;
    if (last === target) return [...path.map((n) => nodes[n]), anchors[to]];
    for (const edge of edges) {
      const next =
        edge[0] === last ? edge[1] : edge[1] === last ? edge[0] : null;
      if (next && !visited.has(next)) {
        visited.add(next);
        queue.push([...path, next]);
      }
    }
  }
  return [nodes.center, anchors[to]];
}
