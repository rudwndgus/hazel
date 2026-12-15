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
import { cityName, userMessage } from "../lib/labels";
const symbols: Record<Activity, string> = {
  idle: "🏠",
  eating: "🍽️",
  working: "💻",
  sleeping: "💤",
  relaxing: "🛋️",
  playing: "🎮",
  exercising: "🏋️",
  studying: "📚",
  away: "🛍️",
  commuting: "🚗",
  missing: "🤍",
};
export function Window() {
  const store = useStore();
  const { me, partner, data, demo } = store;
  const [room, setRoom] = useState("me");
  const partnerReady = demo || data.people.length === 2;
  useEffect(() => {
    if (!partnerReady) setRoom("me");
  }, [partnerReady]);
  const person = room === "me" ? me : partner;
  const [clock, setClock] = useState(DateTime.now());
  const [weather, setWeather] = useState<Weather | null>(null);
  const [weatherError, setWeatherError] = useState(false);
  const [sheet, setSheet] = useState("");
  const [busy, setBusy] = useState(false);
  const [duration, setDuration] = useState("60");
  const [message, setMessage] = useState(me.message);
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
      store.setError(userMessage(e));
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
      store.setError(userMessage(e));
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
      <div className="dual-clock">
        <Clock person={me} now={clock} format={data.preferences.timeFormat} />
        <span
          className="clock-divider"
          style={{ visibility: partnerReady ? "visible" : "hidden" }}
        >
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
        {partnerReady ? (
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
        ) : (
          <div className="city-clock">
            <span className="muted">상대방 연결 대기</span>
          </div>
        )}
      </div>
      <div className="room-toolbar">
        <div className="segmented">
          <button aria-pressed={room === "me"} onClick={() => setRoom("me")}>
            나의 방
          </button>
          <button
            disabled={!partnerReady}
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
                ? "날씨를 불러오지 못했어요"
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
            ) > 65 &&
            partnerReady
          )
            setRoom(room === "me" ? "partner" : "me");
        }}
      >
        <div className="room-location">
          <MapPin size={12} />
          {cityName(person.city)}
        </div>
        <Room
          person={
            demo && room === "partner"
              ? { ...person, activity: "away" }
              : person
          }
          weather={weather}
          motion={
            data.preferences.motion &&
            !matchMedia("(prefers-reduced-motion: reduce)").matches
          }
        />
      </div>
      {weather?.stale && (
        <small className="weather-stale">
          {new Date(weather.fetchedAt).toLocaleTimeString("ko-KR", {
            hour: "2-digit",
            minute: "2-digit",
          })}
          에 확인한 날씨예요
        </small>
      )}
      <div className="activity-controls">
        <div className="activity-line">
          <div className="activity-symbol" aria-hidden="true">
            {symbols[person.activity]}
          </div>
          <div>
            <h1>
              {demo && room === "partner"
                ? "아직 연결된 사람이 없어요"
                : `${person.name} · ${activities[person.activity]}`}
            </h1>
            <p>
              {demo && room === "partner"
                ? "상대방과 연결하면 일상을 나눌 수 있어요."
                : `${relative(person.statusUpdatedAt)} 업데이트됨`}
            </p>
          </div>
        </div>
        <button
          className="status-button"
          disabled={busy}
          onClick={() => setSheet("activity")}
        >
          내 상태 바꾸기
          <ChevronDown size={16} />
        </button>
      </div>
      <div className="call-area">
        <div className={`partner-call ${theirCall ? "active" : ""}`}>
          <Phone size={18} />
          <div>
            <strong>
              {demo || !partnerReady
                ? "아직 연결된 사람이 없어요"
                : theirCall
                  ? "지금 통화할 수 있어요"
                  : "지금은 통화가 어려워요"}
            </strong>
            {!demo && partnerReady && (
              <p>
                {theirCall
                  ? partner.message
                  : "통화가 가능해지면 여기서 확인할 수 있어요."}
              </p>
            )}
            {!demo && partnerReady && theirCall && partner.availableUntil && (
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
            <strong>지금 통화할 수 있어요</strong>
            <p>
              {myCall
                ? me.availableUntil
                  ? `${DateTime.fromISO(me.availableUntil).setZone(me.timezone).toFormat("HH:mm")}까지`
                  : "끄기 전까지"
                : "편하게 연락해도 될 때 켜주세요"}
            </p>
          </div>
          <button
            role="switch"
            aria-label="통화 가능"
            aria-checked={myCall}
            className={`switch ${myCall ? "on" : ""}`}
            disabled={busy}
            onClick={() => (myCall ? void changeCall(false) : setSheet("call"))}
          >
            <span />
          </button>
        </div>
        {!demo && myCall && theirCall && (
          <p className="both-call">
            <Heart size={14} />
            지금 둘 다 통화할 수 있어요
          </p>
        )}
      </div>
      {sheet === "activity" && (
        <Modal title="지금 뭐 하고 있나요?" close={() => setSheet("")}>
          <div className="activity-grid">
            {Object.entries(activities).map(([key, name]) => (
              <button
                key={key}
                aria-label={name}
                disabled={busy}
                aria-pressed={me.activity === key}
                onClick={() => changeActivity(key as Activity)}
              >
                <span aria-hidden="true">{symbols[key as Activity]}</span>
                {name}
                {me.activity === key && (
                  <Check className="selected-check" size={12} />
                )}
              </button>
            ))}
          </div>
        </Modal>
      )}
      {sheet === "call" && (
        <Modal title="통화 가능 시간" close={() => setSheet("")}>
          <form
            className="editor"
            onSubmit={(e) => {
              e.preventDefault();
              void changeCall(true);
            }}
          >
            <p>언제까지 통화할 수 있나요?</p>
            <div className="duration-grid">
              {[
                ["30", "30분"],
                ["60", "1시간"],
                ["120", "2시간"],
                ["0", "끄기 전까지"],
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
              전할 말
              <input
                maxLength={140}
                value={message}
                onChange={(e) => setMessage(e.target.value)}
              />
            </label>
            <button className="primary" disabled={busy}>
              <Phone size={16} />
              {busy ? "저장 중…" : "저장"}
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
        {cityName(person.city)}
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
