import { useEffect, useRef } from "react";
import { DateTime } from "luxon";
import type { Activity, Person, Weather } from "../types";
type Point = { x: number; y: number };
export const anchors: Record<Activity, Point> = {
  idle: { x: 196, y: 176 },
  eating: { x: 103, y: 194 },
  working: { x: 200, y: 115 },
  sleeping: { x: 95, y: 125 },
  relaxing: { x: 257, y: 129 },
  playing: { x: 262, y: 137 },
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
const panePolygons = [
  [
    [417, 182],
    [491, 154],
    [491, 209],
    [417, 237],
  ],
  [
    [505, 149],
    [574, 124],
    [577, 179],
    [505, 205],
  ],
  [
    [417, 251],
    [492, 224],
    [493, 317],
    [417, 344],
  ],
  [
    [506, 219],
    [579, 193],
    [583, 286],
    [507, 313],
  ],
  [
    [369, 201],
    [400, 189],
    [400, 244],
    [368, 257],
  ],
  [
    [367, 270],
    [401, 257],
    [401, 350],
    [365, 362],
  ],
  [
    [590, 191],
    [616, 181],
    [621, 273],
    [592, 283],
  ],
];
export function Room({
  person,
  weather,
  phaseOverride,
  weatherOverride,
  motion,
}: {
  person: Person;
  weather: Weather | null;
  phaseOverride: string;
  weatherOverride: string;
  motion: boolean;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const state = useRef({
    point: { ...anchors[person.activity] },
    path: [] as Point[],
    activity: person.activity,
  });
  const imageRef = useRef<HTMLImageElement | null>(null);
  useEffect(() => {
    const img = new Image();
    img.src = `${import.meta.env.BASE_URL}assets/hazel-room.png`;
    img.onload = () => (imageRef.current = img);
  }, []);
  useEffect(() => {
    state.current = {
      point: { ...anchors[person.activity] },
      path: [],
      activity: person.activity,
    };
  }, [person.id]);
  useEffect(() => {
    const s = state.current;
    if (s.activity !== person.activity) {
      s.path = motion ? route(s.activity, person.activity) : [];
      if (!motion) s.point = { ...anchors[person.activity] };
      s.activity = person.activity;
    }
  }, [person.activity, motion]);
  useEffect(() => {
    const ctx = canvas.current!.getContext("2d")!;
    let id = 0,
      last = 0;
    let running = true;
    const draw = (time: number) => {
      if (!running) return;
      const dt = Math.min((time - last) / 1000, 0.05);
      last = time;
      ctx.clearRect(0, 0, 768, 512);
      ctx.save();
      ctx.scale(2, 2);
      ctx.imageSmoothingEnabled = false;
      const hour = DateTime.now().setZone(person.timezone).hour;
      const local = DateTime.now().setZone(person.timezone);
      let phase =
        hour < 6 || hour >= 20
          ? "night"
          : hour < 8
            ? "dawn"
            : hour >= 17
              ? "sunset"
              : "day";
      if (weather?.sunrise && weather?.sunset) {
        const sunrise = DateTime.fromISO(weather.sunrise, {
          zone: person.timezone,
        });
        const sunset = DateTime.fromISO(weather.sunset, {
          zone: person.timezone,
        });
        phase =
          local < sunrise.minus({ minutes: 30 }) ||
          local > sunset.plus({ minutes: 60 })
            ? "night"
            : local < sunrise.plus({ minutes: 45 })
              ? "dawn"
              : local > sunset.minus({ minutes: 45 })
                ? "sunset"
                : "day";
      }
      if (phaseOverride !== "auto") phase = phaseOverride;
      const night = phase === "night";
      const sleeping = person.activity === "sleeping";
      if (imageRef.current) {
        ctx.drawImage(imageRef.current, 0, 0, 384, 256);
      }
      // The fixed room stays intact; sky, skyline, precipitation, monitor and avatar are separate layers.
      ctx.save();
      ctx.beginPath();
      for (const poly of panePolygons) {
        ctx.moveTo(poly[0][0] / 4, poly[0][1] / 4);
        for (const p of poly.slice(1)) ctx.lineTo(p[0] / 4, p[1] / 4);
        ctx.closePath();
      }
      ctx.clip();
      ctx.fillStyle = night
        ? "#292e46"
        : phase === "sunset"
          ? "#e9ad8c"
          : phase === "dawn"
            ? "#b0adc4"
            : "#a8cbd2";
      ctx.fillRect(83, 25, 80, 70);
      const rain =
        weatherOverride === "auto"
          ? (weather?.code ?? 0)
          : weatherOverride === "rain"
            ? 61
            : weatherOverride === "snow"
              ? 73
              : weatherOverride === "cloud"
                ? 3
                : 0;
      for (let i = 0; i < 13; i++) {
        const x = 87 + i * 6;
        const h = 9 + ((i * 7) % 14);
        ctx.fillStyle = night ? "#44475d" : "#91a8ac";
        ctx.fillRect(x, 87 - h, 5, h);
        if (night) {
          ctx.fillStyle = "#ead69b";
          ctx.fillRect(x + 2, 90 - h, 1, 2);
        }
      }
      if (night) {
        ctx.fillStyle = "#eee4bf";
        ctx.fillRect(130, 40, 4, 4);
        for (let i = 0; i < 18; i++)
          ctx.fillRect(87 + ((i * 19) % 67), 35 + ((i * 13) % 35), 1, 1);
      } else {
        ctx.fillStyle = "#ffefbd";
        ctx.fillRect(125, 43, 5, 5);
      }
      if (rain === 3) {
        ctx.fillStyle = "#c7d0ce";
        for (let i = 0; i < 5; i++)
          ctx.fillRect(
            83 + ((i * 17 + (motion ? time / 200 : 0)) % 80),
            45 + i * 4,
            18,
            4,
          );
      }
      if (rain >= 51) {
        ctx.fillStyle = rain >= 71 && rain <= 86 ? "#fcf7eb" : "#d3e2ec";
        for (let i = 0; i < 36; i++) {
          const x = 85 + ((i * 13) % 75),
            y =
              27 +
              ((i * 19 + (motion ? time / (rain >= 71 ? 120 : 40) : 0)) % 65);
          ctx.fillRect(x, y, 1, rain >= 71 ? 1 : 3);
        }
      }
      ctx.restore();
      // Localized night lighting leaves daylight independent from sleeping status.
      if (night || phase === "dawn") {
        ctx.save();
        ctx.globalCompositeOperation = "source-atop";
        ctx.fillStyle = night ? "#23274755" : "#55436422";
        ctx.fillRect(0, 0, 384, 256);
        ctx.restore();
      }
      if ((night || phase === "sunset") && !sleeping) {
        const light = ctx.createRadialGradient(42, 108, 1, 42, 108, 44);
        light.addColorStop(0, "#ffd18a88");
        light.addColorStop(1, "#ffd18a00");
        ctx.fillStyle = light;
        ctx.fillRect(0, 63, 90, 90);
      }
      if (sleeping) {
        ctx.fillStyle = "#80604b";
        ctx.fillRect(38, 101, 7, 7);
      }
      if (person.activity === "working" || person.activity === "studying") {
        ctx.fillStyle = person.activity === "working" ? "#badce2" : "#e8d9ba";
        ctx.beginPath();
        ctx.moveTo(201, 54);
        ctx.lineTo(222, 62);
        ctx.lineTo(222, 73);
        ctx.lineTo(201, 65);
        ctx.fill();
        if (night) {
          ctx.fillStyle = "#d8eff52a";
          ctx.fillRect(190, 68, 36, 45);
        }
      }
      const s = state.current;
      const next = s.path[0];
      if (next && motion) {
        const dx = next.x - s.point.x,
          dy = next.y - s.point.y;
        const distance = Math.hypot(dx, dy);
        if (distance < 1.4) s.path.shift();
        else {
          s.point.x += (dx / distance) * dt * 28;
          s.point.y += (dy / distance) * dt * 28;
        }
      }
      const moving = s.path.length > 0;
      const hidden =
        !moving &&
        (person.activity === "away" || person.activity === "commuting");
      if (!hidden) {
        const x = Math.round(s.point.x),
          y = Math.round(s.point.y);
        ctx.save();
        ctx.translate(x, y);
        const bob = motion
          ? moving
            ? Math.round(Math.sin(time / 100) * 1)
            : Math.round(Math.sin(time / 650) * 0.5)
          : 0;
        ctx.translate(0, bob);
        ctx.fillStyle = "#503f3d38";
        ctx.beginPath();
        ctx.ellipse(0, 0, 7, 2, 0, 0, Math.PI * 2);
        ctx.fill();
        const hair =
          person.avatar === 1
            ? "#704c39"
            : person.avatar === 2
              ? "#b47e50"
              : "#473934";
        const shirt = person.color;
        if (sleeping && !moving) {
          ctx.rotate(-0.4);
          ctx.fillStyle = hair;
          ctx.fillRect(-8, -9, 9, 8);
          ctx.fillStyle = "#e7bd99";
          ctx.fillRect(-7, -7, 7, 5);
          ctx.fillStyle = "#a4ac8b";
          ctx.fillRect(0, -5, 17, 8);
          ctx.fillStyle = "#e8dfc8";
          ctx.fillRect(0, -5, 17, 2);
          ctx.fillStyle = "#615447";
          ctx.fillRect(-5, -5, 2, 1);
        } else {
          const stride =
            moving && motion ? Math.round(Math.sin(time / 100) * 2) : 0;
          ctx.fillStyle = "#524d55";
          ctx.fillRect(-4, -7, 3, 7 + stride);
          ctx.fillRect(1, -7, 3, 7 - stride);
          ctx.fillStyle = "#775d4a";
          ctx.fillRect(-5, stride, 4, 2);
          ctx.fillRect(1, -stride, 4, 2);
          ctx.fillStyle = shirt;
          ctx.fillRect(-5, -17, 10, 11);
          ctx.fillStyle = "#e7bd99";
          ctx.fillRect(-7, -15, 2, 7);
          ctx.fillRect(5, -15, 2, 7);
          ctx.fillStyle = hair;
          ctx.fillRect(-5, -29, 10, 11);
          ctx.fillRect(-7, -26, 14, 7);
          ctx.fillStyle = "#e7bd99";
          ctx.fillRect(-4, -25, 9, 8);
          ctx.fillStyle = hair;
          ctx.fillRect(-6, -28, 12, 4);
          ctx.fillRect(-6, -24, 3, 7);
          if (person.avatar === 1) ctx.fillRect(5, -24, 3, 10);
          ctx.fillStyle = "#49382f";
          if (Math.floor(time / 130) % 43 !== 0 || !motion) {
            ctx.fillRect(0, -22, 1, 2);
            ctx.fillRect(4, -22, 1, 2);
          }
          ctx.fillStyle = "#c78d7c";
          ctx.fillRect(2, -19, 2, 1);
          if (
            !moving &&
            ["studying", "working", "playing", "eating", "relaxing"].includes(
              person.activity,
            )
          ) {
            ctx.fillStyle =
              person.activity === "studying"
                ? "#f4e4c7"
                : person.activity === "playing"
                  ? "#605569"
                  : "#f0d6b2";
            const hand = motion ? Math.round(Math.sin(time / 220)) : 0;
            ctx.fillRect(2, -13 + hand, 8, 4);
            ctx.fillStyle = "#997b63";
            ctx.fillRect(5, -12 + hand, 1, 3);
          }
        }
        ctx.restore();
        if (!moving && person.activity === "sleeping") {
          ctx.fillStyle = "#b5b3cb";
          ctx.font = "8px monospace";
          ctx.fillText(
            "z z",
            x + 10,
            y - 16 - (motion ? Math.sin(time / 900) * 2 : 0),
          );
        }
        if (!moving && person.activity === "missing") {
          ctx.fillStyle = "#cc8b8c";
          const heartY = y - 38 - (motion ? Math.sin(time / 800) * 2 : 0);
          ctx.fillRect(x - 2, heartY, 2, 2);
          ctx.fillRect(x + 1, heartY, 2, 2);
          ctx.fillRect(x - 1, heartY + 2, 3, 2);
          ctx.fillRect(x, heartY + 4, 1, 1);
        }
        // Foreground furniture lips occlude seated avatar legs without replacing the room.
        if (
          !moving &&
          imageRef.current &&
          ["working", "studying"].includes(person.activity)
        ) {
          ctx.save();
          ctx.beginPath();
          ctx.moveTo(184, 105);
          ctx.lineTo(214, 114);
          ctx.lineTo(216, 120);
          ctx.lineTo(184, 111);
          ctx.closePath();
          ctx.clip();
          ctx.drawImage(imageRef.current, 0, 0, 384, 256);
          ctx.restore();
        }
      }
      if (person.activity === "eating") {
        ctx.fillStyle = "#f3e6c6";
        ctx.beginPath();
        ctx.ellipse(77, 179, 5, 2, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "#a37548";
        ctx.fillRect(75, 177, 4, 2);
      }
      ctx.restore();
      id = requestAnimationFrame(draw);
    };
    id = requestAnimationFrame(draw);
    return () => {
      running = false;
      cancelAnimationFrame(id);
    };
  }, [person, weather, phaseOverride, weatherOverride, motion]);
  return (
    <canvas
      ref={canvas}
      width={768}
      height={512}
      className="room-canvas"
      role="img"
      aria-label={`${person.name}의 아늑한 픽셀 방 · ${person.city}`}
    />
  );
}
