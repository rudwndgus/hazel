import { useLayoutEffect, useRef, type MutableRefObject } from "react";
import type { Star } from "./skyStore";
import { star, ribbon, ease, mix, texture, clamp } from "./paper";
import { quiet } from "./sound";
export type Camera = { x: number; y: number; z: number };
export type Motion = {
  kind:
    | "send"
    | "open"
    | "locked"
    | "draw"
    | "drawn"
    | "reveal"
    | "back"
    | "release"
    | "find"
    | "read";
  s: Star;
  text: string;
  ids?: string[];
  started?: number;
  paper?: DOMRect;
};
const lift = 460,
  folding = 3000,
  landing = 940,
  unfold = 3190,
  approach = 680;
export const durations = {
  send: lift + folding + landing,
  open: approach + unfold,
  locked: 2020,
  draw: 3800,
  drawn: 0,
  reveal: unfold,
  back: approach + unfold,
  release: approach,
  find: 1000,
  read: 0,
};
export type Controls = { zoom: (factor: number) => void; home: () => void };
export function Scene(props: {
  stars: Star[];
  motion: Motion | null;
  controls: MutableRefObject<Controls | undefined>;
  select: (s: Star) => void;
  finish: (m: Motion) => void;
  hide: () => void;
  collapsed: boolean;
  ready: boolean;
  uid: string;
}) {
  const ref = useRef<HTMLCanvasElement>(null),
    live = useRef(props);
  live.current = props;
  useLayoutEffect(() => {
    const el = ref.current!,
      c = el.getContext("2d");
    if (!c) return;
    const reduced = matchMedia("(prefers-reduced-motion: reduce)");
    let cam: Camera = { x: 0.5, y: 0.5, z: 1 },
      startCam = cam,
      w = 0,
      h = 0,
      frame = 0,
      begin = 0,
      prev: Motion | null = null,
      tex: HTMLCanvasElement,
      last = 0,
      paused = 0;
    let wheelUntil = 0,
      loaded = false;
    let priorStars: Star[] | undefined;
    const known = new Set<string>(),
      arrivals = new Map<string, number>();
    let hits: { s: Star; x: number; y: number; r: number }[] = [];
    const pointers = new Map<number, { x: number; y: number }>();
    let down = { x: 0, y: 0 },
      moved = false;
    const extent = () => Math.max(90, h - (live.current.collapsed ? 110 : 228));
    function zoom(k: number, x = w / 2, y = 54 + extent() / 2) {
      if (live.current.motion) return;
      const z = Math.max(1, Math.min(12, cam.z * k)),
        d = 1 / cam.z - 1 / z;
      cam = {
        x: clamp(cam.x + ((x - w / 2) * d) / w),
        y: clamp(cam.y + ((y - 54 - extent() / 2) * d) / extent()),
        z,
      };
      if (z === 1) cam = { x: 0.5, y: 0.5, z };
    }
    props.controls.current = {
      zoom,
      home: () => {
        cam = { x: 0.5, y: 0.5, z: 1 };
      },
    };
    function local(e: PointerEvent | WheelEvent) {
      const b = el.getBoundingClientRect();
      return { x: e.clientX - b.left, y: e.clientY - b.top };
    }
    function wheel(e: WheelEvent) {
      wheelUntil = performance.now() + 150;
      e.preventDefault();
      const a = local(e);
      zoom(Math.exp(-e.deltaY * 0.002), a.x, a.y);
    }
    el.addEventListener("wheel", wheel, { passive: false });
    el.onpointerdown = (e) => {
      if (live.current.motion) return;
      el.setPointerCapture(e.pointerId);
      down = local(e);
      moved = pointers.size > 0;
      pointers.set(e.pointerId, down);
    };
    el.onpointermove = (e) => {
      const old = pointers.get(e.pointerId);
      if (!old || live.current.motion) return;
      const a = local(e);
      pointers.set(e.pointerId, a);
      if (!moved && Math.hypot(a.x - down.x, a.y - down.y) < 6) {
        pointers.set(e.pointerId, old);
        return;
      }
      moved = true;
      const b = [...pointers].find(([id]) => id !== e.pointerId)?.[1];
      if (b)
        zoom(
          Math.hypot(b.x - a.x, b.y - a.y) /
            Math.max(1, Math.hypot(b.x - old.x, b.y - old.y)),
          (a.x + b.x) / 2,
          (a.y + b.y) / 2,
        );
      else
        cam = {
          ...cam,
          x: clamp(cam.x + (old.x - a.x) / w / cam.z),
          y: clamp(cam.y + (old.y - a.y) / extent() / cam.z),
        };
    };
    el.onpointercancel = (e) => {
      pointers.delete(e.pointerId);
      moved = true;
    };
    el.onpointerup = (e) => {
      if (!pointers.delete(e.pointerId) || moved || live.current.motion) return;
      const a = local(e);
      if (Math.hypot(a.x - down.x, a.y - down.y) > 6) return;
      const dist = (v: (typeof hits)[number]) =>
        Math.hypot(v.x - a.x, v.y - a.y);
      const hit = hits
        .filter((v) => dist(v) < Math.max(23, v.r))
        .sort((a, b) => dist(a) - dist(b))[0];
      if (hit) live.current.select(hit.s);
      else live.current.hide();
    };
    function paint(now: number) {
      frame = requestAnimationFrame(paint);
      const { motion: m, stars } = live.current;
      if (
        now > wheelUntil &&
        m === prev &&
        now - last <
          (m && !["read", "drawn"].includes(m.kind)
            ? 12
            : reduced.matches
              ? 80
              : 30) &&
        !pointers.size
      )
        return;
      last = now;
      const ratio = Math.min(stars.length > 250 ? 1.35 : 2, devicePixelRatio);
      if (
        el.clientWidth !== w ||
        el.clientHeight !== h ||
        el.width !== Math.floor(w * ratio)
      ) {
        w = el.clientWidth;
        h = el.clientHeight;
        el.width = w * ratio;
        el.height = h * ratio;
        c!.setTransform(ratio, 0, 0, ratio, 0, 0);
      }
      if (!w || !h) return;
      if (prev !== m) {
        prev = m;
        begin = m?.kind === "draw" ? (m.started ?? now) : now;
        startCam = cam;
        pointers.clear();
        if (m) {
          const width = m.paper?.width || w * 0.9;
          tex = texture(
            m.text,
            width,
            m.paper?.height ||
              Math.max(
                60,
                20 +
                  22 *
                    Math.ceil(
                      m.text.length /
                        Math.max(1, Math.floor((width - 26) / 16)),
                    ),
              ),
          );
        }
      }
      const t = m
        ? reduced.matches
          ? durations[m.kind]
          : Math.max(0, now - begin)
        : 0;
      const time = reduced.matches ? 0 : now * 0.001;
      const cx = w / 2,
        cy = h * 0.46,
        R = Math.min(59, w * 0.15, h * 0.16);
      if (m && (m.kind === "send" || m.kind === "draw" || m.kind === "find")) {
        const f = ease(
            t / (m.kind === "send" ? 2200 : m.kind === "find" ? 920 : 400),
          ),
          find = m.kind === "find";
        cam = {
          x: mix(startCam.x, find ? m.s.x : 0.5, f),
          y: mix(startCam.y, find ? m.s.y : 0.5, f),
          z: mix(startCam.z, find ? 3 : 1, f),
        };
      }
      if (el.dataset.zoom !== cam.z.toFixed(2))
        el.dataset.zoom = cam.z.toFixed(2);
      c!.clearRect(0, 0, w, h);
      const g = c!;
      function dust(x: number, y: number, r: number, alpha: number) {
        g.fillStyle = "rgba(255,224,158," + clamp(alpha) + ")";
        g.beginPath();
        g.arc(x, y, r, 0, 7);
        g.fill();
      }
      for (let i = 1; i < 190; i++) {
        const x = ((i * 0.61803 + 1 - cam.x * 0.09) % 1) * w,
          y = ((i * i * 0.03177 + 1 - cam.y * 0.08) % 1) * h;
        const a = 0.42 + 0.22 * Math.sin(time + i);
        dust(x, y, i % 13 === 0 ? 1.35 : 0.62, a);
        if (!(i % 13)) {
          dust(x, y, 4, a * 0.1);
          g.fillStyle = "#f6d39773";
          g.fillRect(x - 0.4, y - 4, 0.8, 8);
          g.fillRect(x - 3, y - 0.4, 6, 0.8);
        }
      }
      const pos = (s: Star) => {
        const drift = Math.sin(time * 0.72 + (s.seed % 99));
        return {
          x: cx + (s.x - cam.x) * w * cam.z,
          y:
            54 +
            extent() * (0.5 + (s.y - cam.y) * cam.z) +
            (reduced.matches ? 0 : drift * 2),
          a: s.angle + (reduced.matches ? 0 : drift * 0.055),
          r: Math.min(
            130,
            Math.min(15, Math.max(3, 98 / Math.sqrt(stars.length || 1))) *
              s.scale *
              (0.82 + s.depth * 0.28) *
              cam.z,
          ),
        };
      };
      hits = [];
      if (live.current.ready && priorStars !== stars) {
        priorStars = stars;
        const existing = new Set(stars.map((s) => s.id));
        for (const id of known)
          if (!existing.has(id)) {
            known.delete(id);
            arrivals.delete(id);
          }
        for (const s of stars)
          if (!known.has(s.id)) {
            if (loaded && !reduced.matches && s.authorId !== live.current.uid)
              arrivals.set(s.id, now);
            known.add(s.id);
          }
        loaded = true;
      }
      const lineup = m?.kind === "draw" ? m.ids || [] : [];
      for (const s of stars) {
        if (
          (m && m.kind !== "find" && s.id === m.s.id) ||
          lineup.includes(s.id)
        )
          continue;
        let { x, y, r, a } = pos(s);
        const at = arrivals.get(s.id);
        if (at) {
          const u = ease((now - at) / 850);
          y -= 60 * (1 - u);
          x += 24 * (1 - u);
          a += 1 - u;
          r *= 0.4 + 0.6 * u;
          if (u === 1) arrivals.delete(s.id);
        }
        if (x < -r || x > w + r || y < -r || y > h + r) continue;
        hits.push({ s, x, y, r });
        if (s.done || (m?.kind === "find" && s.id === m.s.id))
          dust(x, y, r * 1.23, 0.09);
        star(g, s, x, y, r, a);
        if (s.done && r > 9) {
          g.strokeStyle = "#78502d";
          g.lineWidth = 1.7;
          g.beginPath();
          g.moveTo(x - 5, y);
          g.lineTo(x - 1, y + 4);
          g.lineTo(x + 6, y - 4);
          g.stroke();
        }
      }
      if (!m) return;
      const { s, kind } = m,
        { x, y, r, a } = pos(s);
      if (kind !== "find" && kind !== "send") {
        g.fillStyle =
          "rgba(26,13,10," +
          (kind === "read"
            ? 0.83
            : kind === "open" || kind === "reveal"
              ? mix(0.58, 0.83, ease((t - durations[kind] + 900) / 900))
              : kind === "back"
                ? mix(0.83, 0.58, ease(t / 900))
                : 0.58) *
            (kind === "back" || kind === "release"
              ? ease((durations[kind] - t) / 500)
              : kind === "locked"
                ? ease(Math.min(t, 2020 - t) / 450)
                : kind === "open" || kind === "draw"
                  ? ease(t / 400)
                  : 1) +
          ")";
        g.fillRect(0, 0, w, h);
      }
      function trail(fn: (u: number) => number[], u: number) {
        for (let j = 1; j <= 22; j++) {
          const [xx, yy] = fn(clamp(u - j * 0.009));
          dust(
            xx + Math.sin(j * 4) * 4,
            yy + Math.cos(j) * 6,
            1.75 - j * 0.06,
            Math.sin(u * Math.PI) * (1 - j / 23),
          );
        }
      }
      if (kind === "draw") {
        const winner = stars.find((v) => v.id === s.id) || s;
        const group = lineup
          .map((id) => stars.find((v) => v.id === id))
          .filter(Boolean) as Star[];
        for (const [i, item] of [
          ...group.filter((v) => v.id !== s.id),
          winner,
        ].entries()) {
          const v = pos(item),
            win = item.id === s.id,
            phase = item.seed % 456;
          const u = ease((t - 400) / 900),
            b = ease((t - (win ? 2400 : 3200)) / (win ? 800 : 600));
          const angle =
            (6.28 * i) / Math.max(1, group.length) +
            ease((Math.min(t, win ? 2400 : 3800) - 950) / 2050) * 4.4;
          const radius = R * (1.22 + 0.36 * Math.sin(phase * 2.74));
          const xx = mix(v.x, cx + Math.cos(angle) * radius, u),
            yy = mix(v.y, cy + Math.sin(angle) * radius * 0.8, u);
          const path = (z: number) => [
            mix(xx, win ? cx : v.x, z) +
              Math.sin(Math.PI * z) * (win ? 36 : 10),
            mix(yy, win ? cy : v.y, z) - Math.sin(Math.PI * z) * 48,
          ];
          const [px, py] = path(b);
          if (win) {
            trail(path, b);
            dust(px, py, R * b * 1.18, b * 0.1);
          }
          star(
            g,
            item,
            px,
            py,
            mix(
              mix(
                v.r,
                Math.min(15, 136 / group.length) * (1 + 0.24 * Math.sin(angle)),
                u,
              ),
              win ? R : v.r,
              b,
            ),
            mix(v.a + Math.sin(angle + phase) * u, win ? 0 : v.a, b),
          );
        }
      } else if (kind === "drawn") {
        star(g, s, cx, cy, R, 0.04 * Math.sin(time));
      } else if (kind === "locked") {
        const b = ease(Math.min(t, 2020 - t) / 590);
        star(
          g,
          s,
          mix(x, cx, b),
          mix(y, cy, b),
          mix(r, R, b),
          mix(a, 0, b) +
            0.035 *
              Math.sin(t * 0.009) *
              Math.sin(Math.PI * clamp((t - 650) / 600)),
          0.16,
          1 - 0.48 * Math.sin(Math.PI * clamp((t - 620) / 590)),
        );
      } else if (kind === "send") {
        if (t < lift + folding) {
          const rect = el.getBoundingClientRect(),
            u = ease((t - 120) / 495),
            p = m.paper!;
          ribbon(
            g,
            s,
            tex,
            clamp((t - lift) / folding),
            mix(p.left + p.width / 2 - rect.left, cx, u),
            mix(p.top + p.height / 2 - rect.top, cy, u),
            R,
            -Math.sin(u * Math.PI) * 0.035,
            clamp(t / 380),
          );
        } else {
          const u = ease((t - lift - folding) / landing),
            path = (v: number) => [
              mix(cx, x, v) + Math.sin(Math.PI * v) * (x > cx ? -44 : 44),
              mix(cy, y, v) - Math.sin(Math.PI * v) * Math.min(78, h * 0.14),
            ];
          trail(path, u);
          const [px, py] = path(u);
          star(g, s, px, py, mix(R, r, u), mix(0, a, u));
        }
      } else if (kind !== "read" && kind !== "find") {
        const k =
          kind === "open"
            ? t
            : kind === "back"
              ? durations.back - t
              : kind === "release"
                ? approach - t
                : approach + t;
        if (k <= approach) {
          const u = ease(k / approach);
          star(g, s, mix(x, cx, u), mix(y, cy, u), mix(r, R, u), mix(a, 0, u));
        } else {
          const u = clamp((k - approach) / unfold);
          ribbon(
            g,
            s,
            tex,
            1 - u,
            cx,
            mix(
              cy,
              m.paper
                ? m.paper.top - el.getBoundingClientRect().top + tex.height / 4
                : h * 0.32 - 30 + tex.height / 4,
              ease((u - 0.65) / 0.35),
            ),
            R,
            0,
          );
        }
      }
      if (durations[kind] && t >= durations[kind]) live.current.finish(m);
    }
    function check() {
      cancelAnimationFrame(frame);
      if (document.hidden) {
        paused = performance.now();
        quiet();
      } else {
        if (paused) begin += performance.now() - paused;
        paused = 0;
        frame = requestAnimationFrame(paint);
      }
    }
    document.addEventListener("visibilitychange", check);
    check();
    return () => {
      quiet();
      cancelAnimationFrame(frame);
      document.removeEventListener("visibilitychange", check);
      el.removeEventListener("wheel", wheel);
    };
  }, []);
  return <canvas className="firmament" ref={ref} aria-label="우리의 별하늘" />;
}
