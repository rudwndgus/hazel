import { useEffect, useRef, useState } from "react";
import { Maximize2, Minimize2 } from "lucide-react";
import { DateTime } from "luxon";
import { activities, type Activity, type Person, type Weather } from "../types";
import { camera, ease, mix, overview, scenes, type View } from "./room/scenes";
import { avatar, interior } from "./room/assets";
import { draw } from "./room/draw";
import { route } from "./room/path";
export { route } from "./room/path";

function lighting(zone: string, w: Weather | null) {
  const now = DateTime.now().setZone(zone);
  const sunrise = w?.sunrise
    ? DateTime.fromISO(w.sunrise, { zone })
    : now.startOf("day").plus({ hours: 6 });
  const sunset = w?.sunset
    ? DateTime.fromISO(w.sunset, { zone })
    : now.startOf("day").plus({ hours: 19 });
  return now < sunrise.minus({ minutes: 30 }) ||
    now > sunset.plus({ minutes: 60 })
    ? "night"
    : now < sunrise.plus({ minutes: 45 })
      ? "dawn"
      : now > sunset.minus({ minutes: 45 })
        ? "sunset"
        : "day";
}

export function Room({
  person,
  weather,
  motion,
}: {
  person: Person;
  weather: Weather | null;
  motion: boolean;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [wide, setWide] = useState<Record<string, boolean>>({});
  const { activity: a, id } = person,
    full = !!wide[id];
  const previous = useRef<
    { id: string; a: Activity; start: number; from?: Activity } | undefined
  >(undefined);
  const view = useRef<View>(overview);
  const [error, setError] = useState(false);
  const phase = lighting(person.timezone, weather);
  useEffect(() => {
    const el = canvas.current!,
      c = el.getContext("2d")!;
    let active = true,
      raf = 0,
      last = -100,
      ready = false;
    const scene = scenes[a];
    const resize = () => {
      const width = Math.min(
        1536,
        Math.round(el.clientWidth * Math.min(3, window.devicePixelRatio || 1)),
      );
      if (width && el.width !== width) {
        el.width = width;
        el.height = Math.round((width * 2) / 3);
      }
      last = -100;
    };
    // Change the backing buffer during paint, outside the observer delivery.
    const observer = new ResizeObserver(() => schedule());
    let render: (now: number) => void;
    function schedule() {
      cancelAnimationFrame(raf);
      if (ready && !document.hidden) raf = requestAnimationFrame(render);
    }
    observer.observe(el);
    document.addEventListener("visibilitychange", schedule);
    Promise.all([
      interior(scene.room, person.avatar),
      avatar(person),
      ["sleeping", "eating", "studying"].includes(a)
        ? interior("props", person.avatar)
        : undefined,
    ])
      .then(([room, actor, props]) => {
        if (!active) return;
        setError(false);
        resize();
        const now = performance.now(),
          old = previous.current;
        const changed = old?.id === id && old.a !== a;
        const same = old?.id === id && old.a === a;
        const state = (previous.current = same
          ? old
          : { id, a, start: now, from: changed ? old.a : undefined });
        const origin =
          old?.id === id && scenes[old.a].room === scene.room
            ? view.current
            : overview;
        const walk =
          state.from &&
          scenes[state.from].room === "home" &&
          scene.room === "home" &&
          state.from !== "away" &&
          a !== "away"
            ? route(state.from, a)
            : [];
        const timeStart = state.start;
        render = (clock) => {
          if (!active || document.hidden) return;
          if (
            el.width !==
            Math.min(
              1536,
              Math.round(
                el.clientWidth * Math.min(3, window.devicePixelRatio || 1),
              ),
            )
          )
            resize();
          if (clock - last < 1000 / 25) {
            schedule();
            return;
          }
          last = clock;
          const t = motion ? Math.max(0, (clock - timeStart) / 1000) : 0;
          const empty =
            a === "away" &&
            (!motion ||
              !state.from ||
              Date.now() - Date.parse(person.statusUpdatedAt) > 10000);
          const age = empty ? 4 : t;
          const target =
            full || (a === "away" && age > 2.2) ? overview : scene.view;
          view.current = motion
            ? camera(
                a === "away" && age > 2.2 && !empty && !full
                  ? scene.view
                  : origin,
                target,
                a === "away" && age > 2.2 && !empty && !full
                  ? (age - 2.2) / 0.85
                  : (clock - now) / 850,
              )
            : camera(overview, target, 1);
          const [x, y, z] = view.current;
          c.setTransform(1, 0, 0, 1, 0, 0);
          c.clearRect(0, 0, el.width, el.height);
          const scale = (el.width / 768) * z;
          c.setTransform(
            scale,
            0,
            0,
            scale,
            Math.round(el.width / 2 - x * scale),
            Math.round(el.height / 2 - y * scale),
          );
          c.imageSmoothingEnabled = scale < 1.2;
          let step: View | undefined;
          if (motion && walk.length && t < 0.72) {
            const index = ease(t / 0.72) * (walk.length - 1),
              i = Math.floor(index);
            const start = walk[i],
              end = walk[i + 1] ?? start;
            const final = i === walk.length - 2;
            step = [
              mix(start.x * 2, final ? scene.foot[0] : end.x * 2, index - i),
              mix(start.y * 2, final ? scene.foot[1] : end.y * 2, index - i),
              114,
            ];
          }
          draw(
            c,
            {
              room,
              actor,
              props,
              loft: person.avatar !== 1 && scene.room !== "train",
            },
            a,
            age,
            phase,
            weather?.code ?? 0,
            step,
          );
          el.dataset.scene = a;
          el.dataset.zoom = z.toFixed(2);
          if (
            motion &&
            (a !== "away" ||
              age < 3.2 ||
              clock - now < 900 ||
              (weather?.code ?? 0) >= 51)
          )
            schedule();
        };
        ready = true;
        schedule();
      })
      .catch(() => {
        if (active) setError(true);
      });
    return () => {
      active = false;
      cancelAnimationFrame(raf);
      observer.disconnect();
      document.removeEventListener("visibilitychange", schedule);
    };
  }, [a, id, person.color, person.avatar, motion, weather?.code, phase, full]);
  return (
    <>
      {a !== "idle" && a !== "away" && (
        <button
          className="room-view"
          onClick={() => setWide((old) => ({ ...old, [id]: !full }))}
        >
          {full ? <Maximize2 size={13} /> : <Minimize2 size={13} />}
          {full ? "가까이 보기" : "방 전체 보기"}
        </button>
      )}
      <canvas
        ref={canvas}
        className="room-canvas"
        width={768}
        height={512}
        role="img"
        aria-label={
          person.name +
          "의 아늑한 픽셀 방 · " +
          person.city +
          " · " +
          activities[a]
        }
        data-activity={a}
      />
      {error && (
        <button className="full-button" onClick={() => location.reload()}>
          방 다시 불러오기
        </button>
      )}
    </>
  );
}
