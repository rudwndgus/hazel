import { useEffect, useState } from "react";
import { DateTime } from "luxon";
import {
  Phone,
  Check,
  CloudSun,
  Heart,
  ChevronDown,
  MapPin,
} from "lucide-react";
import { useStore } from "../lib/store";
import { activities, type Activity, type Weather, type Person } from "../types";
import { available, relative } from "../lib/time";
import { getWeather, weatherName } from "../lib/weather";
import { Modal } from "../components/Modal";
import { Room } from "./Room";
const symbols: Record<Activity, string> = {
  idle: "✦",
  eating: "♧",
  working: "▤",
  sleeping: "☾",
  relaxing: "☕",
  playing: "✥",
  studying: "▥",
  away: "⌂",
  commuting: "↝",
  missing: "♡",
};
export function Window() {
  const store = useStore();
  const { me, partner, data, demo } = store;
  const [room, setRoom] = useState("partner");
  const person = room === "me" ? me : partner;
  const [clock, setClock] = useState(DateTime.now());
  const [weather, setWeather] = useState<Weather | null>(null);
  const [weatherError, setWeatherError] = useState(false);
  const [sheet, setSheet] = useState("");
  const [busy, setBusy] = useState(false);
  const [duration, setDuration] = useState("60");
  const [message, setMessage] = useState(me.message);
  const [phase, setPhase] = useState("auto");
  const [weatherEffect, setWeatherEffect] = useState("auto");
  useEffect(() => store.setScope("window", clock.toFormat("yyyy-MM")), []);
  useEffect(() => {
    const id = setInterval(() => setClock(DateTime.now()), 1000);
    return () => clearInterval(id);
  }, []);
  useEffect(() => {
    let controller = new AbortController();
    setWeather(null);
    setWeatherError(false);
    const refresh = () => {
      if (document.hidden) return;
      controller.abort();
      controller = new AbortController();
      getWeather(person, controller.signal)
        .then((w) => {
          setWeather(w);
          setWeatherError(false);
        })
        .catch(() => {
          if (!controller.signal.aborted) setWeatherError(true);
        });
    };
    refresh();
    const timer = setInterval(refresh, 1800000);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      controller.abort();
      clearInterval(timer);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [person.latitude, person.longitude, person.timezone]);
  const changeActivity = async (activity: Activity) => {
    setBusy(true);
    try {
      await store.updatePerson({
        activity,
        statusUpdatedAt: new Date().toISOString(),
      });
      setRoom("me");
      setSheet("");
    } catch (e) {
      store.setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  const changeCall = async (on: boolean) => {
    setBusy(true);
    try {
      await store.updatePerson({
        callAvailable: on,
        availableUntil:
          on && duration !== "0"
            ? new Date(Date.now() + Number(duration) * 60000).toISOString()
            : null,
        message,
      });
      setSheet("");
    } catch (e) {
      store.setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  const temp = weather
    ? data.preferences.temperatureUnit === "f"
      ? Math.round((weather.temperature * 9) / 5 + 32)
      : Math.round(weather.temperature)
    : null;
  const myCall = available(me, clock.toMillis()),
    theirCall = available(partner, clock.toMillis());
  return (
    <section className="window-page">
      <div className="window-intro">
        <span className="eyebrow">A LITTLE CLOSER, EVERY DAY</span>
        <p>서로 다른 시간, 같은 일상.</p>
      </div>
      <div className="dual-clock">
        <Clock person={me} now={clock} format={data.preferences.timeFormat} />
        <span className="clock-divider">
          <Heart size={14} />
          <span>
            {Math.round(
              Math.abs(
                clock.setZone(me.timezone).offset -
                  clock.setZone(partner.timezone).offset,
              ) / 60,
            )}
            시간 차이
          </span>
        </span>
        <Clock
          person={partner}
          now={clock}
          format={data.preferences.timeFormat}
          dayNote={
            clock.setZone(partner.timezone).toISODate() !==
            clock.setZone(me.timezone).toISODate()
              ? clock.setZone(partner.timezone).toISODate()! >
                clock.setZone(me.timezone).toISODate()!
                ? "다음 날"
                : "이전 날"
              : undefined
          }
        />
      </div>
      <div className="room-toolbar">
        <div className="segmented">
          <button aria-pressed={room === "me"} onClick={() => setRoom("me")}>
            나의 방
          </button>
          <button
            aria-pressed={room === "partner"}
            onClick={() => setRoom("partner")}
          >
            너의 방
          </button>
        </div>
        <div className="weather-label">
          <CloudSun size={15} />
          <span>
            {temp !== null
              ? `${temp}°${data.preferences.temperatureUnit.toUpperCase()} · ${weatherName(weather!.code)}`
              : weatherError
                ? "날씨 연결 대기"
                : "날씨 확인 중"}
          </span>
        </div>
      </div>
      <div
        className="room-stage"
        onTouchStart={(e) => {
          e.currentTarget.dataset.touch = String(e.touches[0].clientX);
        }}
        onTouchEnd={(e) => {
          if (
            Math.abs(
              e.changedTouches[0].clientX -
                Number(e.currentTarget.dataset.touch),
            ) > 65
          )
            setRoom(room === "me" ? "partner" : "me");
        }}
      >
        <div className="room-location">
          <MapPin size={12} />
          {person.city}
          <span>{room === "me" ? "나의 작은 공간" : "너의 작은 공간"}</span>
        </div>
        <Room
          person={person}
          weather={weather}
          phaseOverride={phase}
          weatherOverride={weatherEffect}
          motion={
            data.preferences.motion &&
            !matchMedia("(prefers-reduced-motion: reduce)").matches
          }
        />
        <div className="room-caption">
          <i /> {person.name}의 하루를 들여다보는 중
        </div>
      </div>
      {weather?.stale && (
        <small className="weather-stale">
          마지막 날씨 ·{" "}
          {new Date(weather.fetchedAt).toLocaleTimeString("ko-KR")} · 업데이트
          대기
        </small>
      )}
      <div className="activity-line">
        <div className="activity-symbol">{symbols[person.activity]}</div>
        <div>
          <h1>
            {person.name}, {activities[person.activity]}
          </h1>
          <p>
            {relative(person.statusUpdatedAt)}에 직접 선택한 상태
            {demo ? " · 체험 데이터" : ""}
          </p>
        </div>
      </div>
      <button
        className="status-button"
        disabled={busy}
        onClick={() => setSheet("activity")}
      >
        나의 상태 바꾸기
        <ChevronDown size={16} />
      </button>
      <div className="call-area">
        <div className={`partner-call ${theirCall ? "active" : ""}`}>
          <Phone size={18} />
          <div>
            <strong>
              {theirCall ? "지금 전화해도 좋아요!" : "지금은 통화하기 어려워요"}
            </strong>
            <p>
              {theirCall
                ? partner.message
                : `${partner.name}의 통화 가능 소식을 기다려요`}
            </p>
            {theirCall && partner.availableUntil && (
              <small>
                {DateTime.fromISO(partner.availableUntil)
                  .setZone(me.timezone)
                  .toFormat("HH:mm")}
                까지 · 내 시간
              </small>
            )}
          </div>
        </div>
        <div className="my-call">
          <div>
            <strong>나는 지금 통화 가능</strong>
            <p>
              {myCall
                ? me.availableUntil
                  ? `${DateTime.fromISO(me.availableUntil).setZone(me.timezone).toFormat("HH:mm")}까지`
                  : "직접 종료할 때까지"
                : "목소리로 더 가까워지는 시간"}
            </p>
          </div>
          <button
            role="switch"
            aria-label="나는 지금 통화 가능"
            aria-checked={myCall}
            className={`switch ${myCall ? "on" : ""}`}
            disabled={busy}
            onClick={() => (myCall ? void changeCall(false) : setSheet("call"))}
          >
            <span />
          </button>
        </div>
        {myCall && theirCall && (
          <p className="both-call">
            <Heart size={14} />
            지금 둘 다 통화할 수 있어요!
          </p>
        )}
      </div>
      {demo && (
        <details className="demo-controls">
          <summary>체험 모드 · 방의 분위기 바꿔보기</summary>
          <div className="form-row">
            <label>
              시간
              <select
                aria-label="체험 시간"
                value={phase}
                onChange={(e) => setPhase(e.target.value)}
              >
                <option value="auto">현지 시간</option>
                <option value="day">낮</option>
                <option value="sunset">노을</option>
                <option value="night">밤</option>
              </select>
            </label>
            <label>
              날씨
              <select
                aria-label="체험 날씨"
                value={weatherEffect}
                onChange={(e) => setWeatherEffect(e.target.value)}
              >
                <option value="auto">실제 날씨</option>
                <option value="clear">맑음</option>
                <option value="cloud">구름</option>
                <option value="rain">비</option>
                <option value="snow">눈</option>
              </select>
            </label>
          </div>
        </details>
      )}
      {sheet === "activity" && (
        <Modal title="지금 뭐 하고 있어요?" close={() => setSheet("")}>
          <p className="sheet-description">내가 고른 지금의 일상을 전해요.</p>
          <div className="activity-grid">
            {Object.entries(activities).map(([key, name]) => (
              <button
                key={key}
                aria-label={name}
                disabled={busy}
                aria-pressed={me.activity === key}
                onClick={() => changeActivity(key as Activity)}
              >
                <span>{symbols[key as Activity]}</span>
                {name}
                {me.activity === key && (
                  <Check className="selected-check" size={12} />
                )}
              </button>
            ))}
          </div>
          <p className="muted sheet-description">
            {demo
              ? "체험 모드에서는 이 브라우저에만 저장돼요."
              : "저장 후 상대방에게 실시간으로 반영돼요."}
          </p>
        </Modal>
      )}
      {sheet === "call" && (
        <Modal title="목소리 들려줄 시간" close={() => setSheet("")}>
          <form
            className="editor"
            onSubmit={(e) => {
              e.preventDefault();
              void changeCall(true);
            }}
          >
            <p>얼마나 통화할 수 있나요?</p>
            <div className="duration-grid">
              {[
                ["30", "30분"],
                ["60", "1시간"],
                ["120", "2시간"],
                ["0", "직접 종료"],
              ].map(([value, label]) => (
                <button
                  type="button"
                  key={value}
                  aria-pressed={duration === value}
                  onClick={() => setDuration(value)}
                >
                  {label}
                </button>
              ))}
            </div>
            <label>
              너에게 전할 한마디
              <input
                maxLength={140}
                value={message}
                onChange={(e) => setMessage(e.target.value)}
              />
            </label>
            <small className="muted">
              {demo
                ? "체험 모드 · 실제 공유 및 푸시 알림은 발송되지 않아요."
                : "앱 내 상태를 공유해요. 푸시 알림은 아직 연결되지 않았어요."}
            </small>
            <button className="primary" disabled={busy}>
              <Phone size={16} />
              {busy ? "저장 중…" : "통화 가능으로 바꾸기"}
            </button>
          </form>
        </Modal>
      )}
    </section>
  );
}
function Clock({
  person,
  now,
  format,
  dayNote,
}: {
  person: Person;
  now: DateTime;
  format: string;
  dayNote?: string;
}) {
  const local = now.setZone(person.timezone);
  const hour = local.hour;
  return (
    <div className="city-clock">
      <span className="city-name">
        {person.city.toUpperCase()}
        <i style={{ background: person.color }} />
      </span>
      <time>
        {local.toFormat(format === "12" ? "h:mm" : "HH:mm")}
        <small>
          {format === "12"
            ? local.toFormat("a")
            : hour < 6 || hour >= 20
              ? "☾"
              : "☀"}
        </small>
      </time>
      <span className="clock-date">
        {local.setLocale("ko").toFormat("M월 d일 cccc")}{" "}
        {dayNote ? `· ${dayNote}` : ""} ·{" "}
        {hour < 6 || hour >= 20
          ? "밤"
          : hour < 12
            ? "아침"
            : hour < 17
              ? "낮"
              : "저녁"}
      </span>
    </div>
  );
}
