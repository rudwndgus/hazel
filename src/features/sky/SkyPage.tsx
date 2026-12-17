import { createPortal, flushSync } from "react-dom";
import { useLayoutEffect, useEffect, useRef, useState } from "react";
import { Timestamp } from "firebase/firestore";
import {
  Feather,
  Minus,
  Plus,
  Scan,
  BookOpen,
  Sparkles,
  ChevronDown,
  Lock,
  Send,
  RotateCcw,
} from "lucide-react";
import { useStore } from "../../lib/store";
import { today } from "../../lib/time";
import { useMemories } from "../../lib/memories";
import { MemoryEditor } from "../Memories";
import { EventEditor } from "../Calendar";
import { Collection, dateOf } from "./Collection";
import { Scene, type Motion, type Controls } from "./Scene";
import { useSky, type Star } from "./skyStore";
import { prime, sound } from "./sound";
import "./sky.css";
export default function SkyPage() {
  const { me, partner, data } = useStore();
  const [list, show] = useState(""),
    sky = useSky(!!list),
    { stars } = sky;
  const [motion, move] = useState<Motion | null>(null),
    [text, type] = useState(""),
    [secret, lock] = useState(false),
    [small, collapse] = useState(false),
    [note, say] = useState(""),
    [busy, wait] = useState(false),
    [editing, edit] = useState(false),
    [draft, write] = useState(""),
    [link, setLink] = useState("");
  const controls = useRef<Controls | undefined>(undefined),
    paper = useRef<HTMLTextAreaElement>(null),
    guard = useRef(false),
    focus = useRef<HTMLButtonElement>(null);
  const day = today(me.timezone),
    memories = useMemories(day.slice(0, 7), 24, false, false);
  const skyRef = useRef<HTMLElement>(null);
  const dock = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const el = skyRef.current!,
      vv = window.visualViewport;
    const theme = document.querySelector<HTMLMetaElement>(
      'meta[name="theme-color"]',
    );
    const old = theme?.content;
    if (theme) theme.content = "#251916";
    let baseline = window.innerHeight,
      keyboard = false,
      pending = false;
    let width = window.innerWidth,
      blurTimer = 0;
    let frame = 0;
    function adjust() {
      if (width !== window.innerWidth) {
        width = window.innerWidth;
        baseline = window.innerHeight;
      }
      const focused = document.activeElement?.matches(
        ".sky-dock textarea.wish-strip",
      );
      const height = vv?.height ?? window.innerHeight;
      if (!keyboard && !focused) baseline = window.innerHeight;
      const resized = Math.max(baseline, window.innerHeight) - height > 95;
      if (resized || !focused) pending = false;
      keyboard = !!(focused || keyboard) && (resized || pending);
      el.toggleAttribute("data-keyboard", keyboard);
      const tray = dock.current;
      if (!tray) return;
      const box = el.getBoundingClientRect();
      const top = vv?.offsetTop ?? 0;
      // Keep the native control mounted outside the canvas clipping context.
      // Safari can pan the visual viewport without shrinking the layout viewport.
      tray.toggleAttribute("data-keyboard", keyboard);
      tray.style.left = box.left + "px";
      tray.style.width = box.width + "px";
      tray.style.top =
        (keyboard
          ? top + (pending ? height * 0.48 : height) - 10
          : Math.min(box.bottom, top + height)) + "px";
      tray.style.setProperty(
        "--writing-room",
        Math.max(64, (pending ? height * 0.48 : height) - 145) + "px",
      );
    }
    function settle() {
      // On touch devices the keyboard may cover the page before the
      // first visualViewport notification. Place blank paper in view now.
      if (
        document.activeElement === paper.current &&
        paper.current &&
        navigator.maxTouchPoints > 0
      )
        pending = true;
      cancelAnimationFrame(frame);
      const end = performance.now() + 650;
      function measure() {
        adjust();
        if (performance.now() < end) frame = requestAnimationFrame(measure);
      }
      measure();
    }
    const blur = () => {
      window.clearTimeout(blurTimer);
      blurTimer = window.setTimeout(() => {
        if (document.activeElement !== paper.current) keyboard = false;
        adjust();
      }, 350);
    };
    const observer = new ResizeObserver(adjust);
    observer.observe(el);
    adjust();
    vv?.addEventListener("resize", adjust);
    vv?.addEventListener("scroll", adjust);
    window.addEventListener("resize", adjust);
    document.addEventListener("focusin", settle);
    document.addEventListener("focusout", blur);
    return () => {
      window.clearTimeout(blurTimer);
      cancelAnimationFrame(frame);
      observer.disconnect();
      if (theme && old) theme.content = old;
      vv?.removeEventListener("resize", adjust);
      vv?.removeEventListener("scroll", adjust);
      window.removeEventListener("resize", adjust);
      document.removeEventListener("focusin", settle);
      document.removeEventListener("focusout", blur);
    };
  }, [small, !!motion]);
  const current = stars.find((s) => s.id === motion?.s.id),
    owner = current?.authorId === me.id;
  const active = motion?.kind;
  useEffect(() => {
    if (active !== "read" && active !== "drawn") return;
    function key(e: KeyboardEvent) {
      if (e.key !== "Escape" || link || busy) return;
      if (editing) {
        edit(false);
        return;
      }
      move((m) => m && { ...m, kind: m.kind === "read" ? "back" : "release" });
    }
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [active, link, busy, editing]);
  useEffect(() => {
    if (note) {
      const id = setTimeout(() => say(""), 4100);
      return () => clearTimeout(id);
    }
  }, [note]);
  useEffect(() => {
    if (active === "read" || active === "drawn")
      focus.current?.focus({ preventScroll: true });
    if (active === "locked") say("이 별은 비밀이래요!");
  }, [active]);
  useEffect(() => {
    if (!motion || active === "send") return;
    if (!current) {
      move(null);
      edit(false);
      setLink("");
      return;
    }
    if (active === "read") {
      let valid = true;
      sky
        .read(current)
        .then((t) => {
          if (valid && t !== motion.text) move({ ...motion, text: t });
        })
        .catch(() => {
          if (valid) say("소원을 다시 펼쳐 주세요.");
        });
      return () => {
        valid = false;
      };
    }
  }, [current?.updated?.seconds, current?.updated?.nanoseconds, active]);
  async function run(fn: () => Promise<void>) {
    if (guard.current) return;
    prime();
    guard.current = true;
    wait(true);
    say("");
    try {
      if (!navigator.onLine) throw Error();
      await fn();
    } catch {
      say("연결을 확인한 뒤 다시 시도해 주세요.");
    } finally {
      guard.current = false;
      wait(false);
    }
  }
  function pick(s: Star) {
    if (motion || busy) return;
    show("");
    if (s.secret && s.authorId !== me.id) {
      move({ kind: "locked", s, text: "" });
      return;
    }
    void run(async () => {
      const text = await sky.read(s);
      sound("open");
      move({ kind: "open", s, text });
    });
  }
  function send() {
    if (motion || !text.trim() || busy || !paper.current) return;
    const sheet = paper.current;
    const closing = skyRef.current?.hasAttribute("data-keyboard");
    const settled = closing
      ? new Promise<void>((resolve) => window.setTimeout(resolve, 380))
      : Promise.resolve();
    paper.current.blur();

    void run(async () => {
      const s = await sky.create(text.trim(), secret);
      await settled;
      const rect = sheet.getBoundingClientRect();
      sound("send");
      move({ kind: "send", s, text: text.trim(), paper: rect });
      type("");
      lock(false);
    });
  }
  function draw() {
    if (motion || busy) return;
    const pool = stars.filter((s) => !s.secret && !s.done);
    if (!pool.length) {
      say("아직 뽑을 수 있는 공개 별이 없어요.");
      return;
    }
    const s = pool[Math.floor(Math.random() * pool.length)];
    sound("draw");
    move({
      kind: "draw",
      started: performance.now(),
      s,
      ids: [
        s.id,
        ...pool
          .filter((v) => v !== s)
          .slice(0, 35)
          .map((v) => v.id),
      ],
      text: "",
    });
  }
  function finish(m: Motion) {
    move((old) =>
      old !== m
        ? old
        : m.kind === "draw"
          ? { ...m, kind: "drawn" }
          : ["reveal", "open"].includes(m.kind)
            ? { ...m, kind: "read" }
            : null,
    );
  }
  function change(patch: Partial<Star> | null, body?: string) {
    if (!current) return;
    void run(async () => {
      await sky.change(current.id, patch, body);
      edit(false);
      if (!patch) move(null);
      else if (body) move((m) => m && { ...m, text: body });
    });
  }
  const saved = (id: string, date: string) => {
    if (current)
      sky
        .change(
          current.id,
          link === "memory"
            ? { memoryId: id, memoryDate: date }
            : { eventId: id, eventDate: date },
        )
        .then(() => say("저장했어요."))
        .catch(() => say("저장했지만 별과 연결하지 못했어요."));
  };
  const close = () => setLink("");
  const wish = motion?.text || "";
  return (
    <section
      ref={skyRef}
      className="sky"
      data-motion={active || "idle"}
      aria-label="별하늘"
    >
      <Scene
        uid={me.id}
        ready={sky.ready}
        stars={stars}
        motion={motion}
        controls={controls}
        select={pick}
        finish={finish}
        hide={() => collapse(!small)}
        collapsed={small}
      />
      {motion?.kind === "send" && motion.paper && (
        <div
          aria-hidden="true"
          className="paper-stack released"
          style={{
            height: motion.paper.height,
            width: motion.paper.width,
            left:
              motion.paper.left -
              (skyRef.current?.getBoundingClientRect().left ?? 0),
            top:
              motion.paper.top -
              (skyRef.current?.getBoundingClientRect().top ?? 0) +
              4,
          }}
        />
      )}
      {!motion && (
        <>
          <div className="sky-top">
            <button
              onClick={() => show("all")}
              aria-label={"우리의 별 " + stars.length + "개"}
            >
              <Sparkles size={17} />
              우리의 별 {stars.length}개
            </button>
            <button onClick={() => show("mine")} aria-label="나의 별 모아보기">
              <BookOpen size={17} />
              나의 별
            </button>
          </div>
          {sky.ready && !stars.length && !sky.error && (
            <div className="first-wish">
              <span>☾</span>첫 번째 별에 어떤 소원을 담을까요?
            </div>
          )}
          {stars.length > 0 && (
            <div className="sky-tools">
              <button
                aria-label="확대"
                onClick={() => controls.current?.zoom(1.6)}
              >
                <Plus />
              </button>
              <button
                aria-label="축소"
                onClick={() => controls.current?.zoom(0.625)}
              >
                <Minus />
              </button>
              <button
                aria-label="전체 하늘로"
                onClick={() => controls.current?.home()}
              >
                <Scan />
              </button>
            </div>
          )}
          {small ? (
            <button
              className="sky-write"
              onClick={() => {
                flushSync(() => collapse(false));
                paper.current?.focus({ preventScroll: true });
              }}
            >
              <Feather size={17} />
              소원 쓰기
            </button>
          ) : (
            createPortal(
              <div className="sky-dock" ref={dock}>
                <div className="sky-compose">
                  <button
                    className="sky-min"
                    aria-label="작성란 접기"
                    onClick={() => collapse(true)}
                  >
                    <ChevronDown size={18} />
                  </button>
                  <section className="paper-stack">
                    <textarea
                      className="wish-strip"
                      ref={paper}
                      aria-label="소원"
                      placeholder="우리, 나중에 같이…"
                      rows={2}
                      maxLength={90}
                      value={text}
                      readOnly={busy}
                      onFocus={(e) => {
                        e.currentTarget.style.height =
                          Math.max(64, e.currentTarget.scrollHeight) + "px";
                      }}
                      onChange={(e) => {
                        type(e.target.value.replace(/[\r\n]+/g, " "));
                        e.target.style.height = "auto";
                        e.target.style.height =
                          Math.max(64, e.target.scrollHeight) + "px";
                      }}
                    />
                  </section>
                  <div>
                    <label>
                      <input
                        type="checkbox"
                        checked={secret}
                        disabled={busy}
                        onChange={(e) => lock(e.target.checked)}
                      />
                      비밀로 하기
                    </label>
                    <button
                      className="gold"
                      onPointerDown={(e) => {
                        if (document.activeElement === paper.current)
                          e.preventDefault();
                      }}
                      onClick={send}
                      disabled={!text.trim() || busy || !sky.ready}
                    >
                      <Send size={15} />
                      별로 접어 보내기
                    </button>
                  </div>
                  <button
                    className="sky-draw"
                    onClick={draw}
                    disabled={busy || !sky.ready}
                  >
                    <Sparkles size={17} />
                    오늘 우리 뭐 할까?
                  </button>
                </div>
              </div>,
              document.body,
            )
          )}
        </>
      )}
      {active === "drawn" && (
        <>
          <button
            ref={focus}
            className="draw-open"
            onClick={() => {
              if (current && !current.done && !current.secret) {
                sound("open");
                void run(async () =>
                  move({
                    ...motion!,
                    kind: "reveal",
                    text: await sky.read(current),
                  }),
                );
              } else move(null);
            }}
          >
            별 펼치기
          </button>
          <button
            className="sky-write"
            onClick={() => move({ ...motion!, kind: "release" })}
          >
            다시 하늘로
          </button>
        </>
      )}
      {current && active === "read" && (
        <div className="wish-read">
          <small>
            {owner ? me.name : partner.name} · {dateOf(current)}{" "}
            {current.secret ? " · 비밀" : ""}
            {current.done ? " · 이룬 소원" : ""}
          </small>
          {editing ? (
            <textarea
              className="wish-strip"
              autoFocus
              maxLength={90}
              rows={4}
              aria-label="소원 수정"
              value={draft}
              onChange={(e) => write(e.target.value.replace(/[\r\n]+/g, " "))}
            />
          ) : (
            <p className="wish-strip">{wish}</p>
          )}
          {editing ? (
            <div>
              <button onClick={() => edit(false)}>취소</button>
              <button
                disabled={!draft.trim() || busy}
                className="gold"
                onClick={() => change({}, draft.trim())}
              >
                저장
              </button>
            </div>
          ) : (
            <>
              <div>
                {!current.secret && (
                  <>
                    <button className="gold" onClick={() => setLink("event")}>
                      우리 이거 하자!
                    </button>
                    <button onClick={() => setLink("memory")}>
                      추억 남기기
                    </button>
                  </>
                )}
                {!current.done && (
                  <button onClick={() => change({ done: true })}>
                    소원을 이뤘어요
                  </button>
                )}
              </div>
              <div>
                {current.eventDate && (
                  <a
                    href={
                      "#/calendar?event=" +
                      current.eventId +
                      "&date=" +
                      current.eventDate
                    }
                  >
                    연결된 일정 보기
                  </a>
                )}
                {current.memoryDate && (
                  <a
                    href={
                      "#/calendar?photo=" +
                      current.memoryId +
                      "&date=" +
                      current.memoryDate
                    }
                  >
                    추억 보기
                  </a>
                )}
              </div>
              {owner && (
                <div>
                  <button
                    onClick={() => {
                      write(wish);
                      edit(true);
                    }}
                  >
                    수정
                  </button>
                  {current.secret && (
                    <button
                      onClick={() => {
                        if (
                          confirm(
                            "상대방에게 공개할까요? 공개한 별은 다시 숨길 수 없어요.",
                          )
                        )
                          change({ secret: false });
                      }}
                    >
                      <Lock size={14} />
                      비밀 해제
                    </button>
                  )}
                  <button
                    onClick={() => {
                      if (confirm("이 별을 지울까요? 지우면 되돌릴 수 없어요."))
                        change(null);
                    }}
                  >
                    삭제
                  </button>
                </div>
              )}
              <button
                ref={focus}
                disabled={busy}
                onClick={(e) => {
                  sound("back");
                  move({
                    ...motion!,
                    s: current,
                    kind: "back",
                    paper: e.currentTarget
                      .parentElement!.querySelector("p")!
                      .getBoundingClientRect(),
                  });
                }}
              >
                <RotateCcw size={15} />
                다시 하늘로
              </button>
            </>
          )}
        </div>
      )}
      {list && (
        <Collection
          all={list === "all"}
          items={stars.filter((s) => list === "all" || s.authorId === me.id)}
          texts={sky.texts}
          close={() => show("")}
          open={pick}
          find={(s) => {
            show("");
            move({ kind: "find", s, text: "" });
          }}
        />
      )}
      {link === "event" && (
        <EventEditor
          key={current?.id}
          entry={{
            id: crypto.randomUUID(),
            createdBy: me.id,
            ownerId: me.id,
            eventType: "shared",
            title: wish,
            allDay: false,
            localStartDate: "",
            localEndDate: "",
            startsAtUtc: "",
            endsAtUtc: "",
            inputTimezone: me.timezone,
            notes: "",
            updatedBy: me.id,
          }}
          close={close}
          onSaved={saved}
        />
      )}
      {link === "memory" && (
        <MemoryEditor
          date={day}
          initialTitle={wish}
          events={data.events}
          writeLocal={memories.writeLocal}
          close={close}
          onSaved={saved}
        />
      )}
      {(sky.error || note || busy) && (
        <div className="sky-msg" role="status">
          {sky.error ? (
            <button onClick={sky.reload}>{sky.error} 다시 시도</button>
          ) : (
            note || "잠시만요…"
          )}
        </div>
      )}
    </section>
  );
}
