import { useEffect, useState } from "react";
import { DateTime } from "luxon";
import {
  ChevronLeft,
  ChevronRight,
  Plus,
  CalendarDays,
  Pencil,
  Trash2,
} from "lucide-react";
import { useStore } from "../lib/store";
import { eventOnDate, formatMoment, localToUtc, today } from "../lib/time";
import type { CalendarEvent } from "../types";
import { Modal } from "../components/Modal";
export function Calendar() {
  const store = useStore();
  const { data, me, partner } = store;
  const [month, setMonth] = useState(
    DateTime.now().setZone(me.timezone).startOf("month"),
  );
  const [selected, setSelected] = useState(today(me.timezone));
  const [editor, setEditor] = useState<CalendarEvent | null>(null);
  useEffect(
    () => store.setScope("calendar", month.toFormat("yyyy-MM")),
    [month],
  );
  const start = month.minus({ days: month.weekday % 7 });
  const days = Array.from({ length: 42 }, (_, i) => start.plus({ days: i }));
  const entries = data.events
    .filter((e) => eventOnDate(e, selected, me.timezone))
    .sort((a, b) => a.startsAtUtc.localeCompare(b.startsAtUtc));
  const create = () =>
    setEditor({
      id: crypto.randomUUID(),
      createdBy: me.id,
      ownerId: me.id,
      eventType: "shared",
      title: "",
      allDay: false,
      localStartDate: selected,
      localEndDate: selected,
      startsAtUtc: "",
      endsAtUtc: "",
      inputTimezone: me.timezone,
      notes: "",
      updatedBy: me.id,
    });
  return (
    <section className="page calendar-page">
      <div className="page-heading">
        <span className="eyebrow">TIME FOR US</span>
        <h1>우리의 달력</h1>
        <p>함께할 시간들을 기록해요</p>
      </div>
      <div className="paper-calendar">
        <div className="calendar-binding">
          <i />
          <i />
        </div>
        <div className="month-picker">
          <button
            aria-label="이전 달"
            onClick={() => setMonth(month.minus({ months: 1 }))}
          >
            <ChevronLeft size={20} />
          </button>
          <h2>{month.toFormat("yyyy년 M월")}</h2>
          <button
            aria-label="다음 달"
            onClick={() => setMonth(month.plus({ months: 1 }))}
          >
            <ChevronRight size={20} />
          </button>
        </div>
        <button
          className="today-button"
          onClick={() => {
            const d = today(me.timezone);
            setSelected(d);
            setMonth(DateTime.fromISO(d).startOf("month"));
          }}
        >
          오늘로
        </button>
        <div className="calendar-grid weekdays">
          {["일", "월", "화", "수", "목", "금", "토"].map((day) => (
            <span key={day}>{day}</span>
          ))}
        </div>
        <div className="calendar-grid">
          {days.map((d) => {
            const date = d.toISODate()!;
            const events = data.events.filter((e) =>
              eventOnDate(e, date, me.timezone),
            );
            return (
              <button
                aria-label={`${date}${events.length ? `, 일정 ${events.length}개` : ""}`}
                aria-pressed={date === selected}
                key={date}
                className={`${d.month !== month.month ? "other-month" : ""} ${date === today(me.timezone) ? "is-today" : ""}`}
                onClick={() => setSelected(date)}
              >
                <span>{d.day}</span>
                <span className="event-dots">
                  {Array.from(
                    new Set(
                      events.map((e) =>
                        e.eventType === "shared"
                          ? "shared"
                          : e.ownerId === me.id
                            ? "mine"
                            : "theirs",
                      ),
                    ),
                  ).map((kind) => (
                    <i key={kind} className={kind} />
                  ))}
                </span>
              </button>
            );
          })}
        </div>
        <div className="calendar-key">
          <span>
            <i className="mine" />나
          </span>
          <span>
            <i className="theirs" />너
          </span>
          <span>
            <i className="shared" />
            우리
          </span>
        </div>
      </div>
      <div className="section-heading">
        <h2>
          {DateTime.fromISO(selected).setLocale("ko").toFormat("M월 d일 cccc")}
        </h2>
        <button
          aria-label="일정 추가"
          className="small-button"
          onClick={create}
        >
          <Plus size={16} />
          일정
        </button>
      </div>
      <div className="event-list">
        {entries.length ? (
          entries.map((event) => (
            <article
              className={`event-item ${event.eventType === "shared" ? "shared" : event.ownerId === me.id ? "mine" : "theirs"}`}
              key={event.id}
            >
              <small>
                {event.eventType === "shared"
                  ? "우리의 일정"
                  : `${event.ownerId === me.id ? me.name : partner.name}의 일정`}
              </small>
              <h3>{event.title}</h3>
              {event.allDay ? (
                <p>
                  종일 · {event.localStartDate}
                  {event.localEndDate !== event.localStartDate
                    ? ` ~ ${event.localEndDate}`
                    : ""}
                </p>
              ) : (
                <>
                  <p>
                    {me.city} · {formatMoment(event.startsAtUtc, me.timezone)} ~{" "}
                    {formatMoment(event.endsAtUtc, me.timezone)}
                  </p>
                  <p className="muted">
                    {partner.city} ·{" "}
                    {formatMoment(event.startsAtUtc, partner.timezone)} ~{" "}
                    {formatMoment(event.endsAtUtc, partner.timezone)}
                  </p>
                </>
              )}
              <p className="event-notes">{event.notes}</p>
              {(event.eventType === "shared" || event.ownerId === me.id) && (
                <div className="actions">
                  <button onClick={() => setEditor(event)}>
                    <Pencil size={15} />
                    수정
                  </button>
                  <button
                    className="danger"
                    onClick={async () => {
                      if (confirm("이 일정을 삭제할까요?"))
                        try {
                          await store.removeEvent(event.id);
                        } catch (e) {
                          store.setError((e as Error).message);
                        }
                    }}
                  >
                    <Trash2 size={15} />
                    삭제
                  </button>
                </div>
              )}
            </article>
          ))
        ) : (
          <div className="empty small">
            <CalendarDays size={30} strokeWidth={1} />
            <p>
              아직 등록된 일정이 없어요.
              <br />
              함께할 작은 약속을 남겨보세요.
            </p>
          </div>
        )}
      </div>
      {editor && <EventEditor entry={editor} close={() => setEditor(null)} />}
    </section>
  );
}
function EventEditor({
  entry,
  close,
}: {
  entry: CalendarEvent;
  close: () => void;
}) {
  const store = useStore();
  const [draft, setDraft] = useState(entry);
  const zone = draft.inputTimezone;
  const [start, setStart] = useState(
    entry.startsAtUtc
      ? DateTime.fromISO(entry.startsAtUtc).setZone(zone).toFormat("HH:mm")
      : "20:00",
  );
  const [end, setEnd] = useState(
    entry.endsAtUtc
      ? DateTime.fromISO(entry.endsAtUtc).setZone(zone).toFormat("HH:mm")
      : "21:00",
  );
  const [ambiguity, setAmbiguity] = useState<"reject" | "earlier" | "later">(
    "reject",
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  let preview = "";
  try {
    const utc = localToUtc(draft.localStartDate, start, zone, ambiguity);
    preview = `${store.me.city} ${formatMoment(utc, store.me.timezone)} / ${store.partner.city} ${formatMoment(utc, store.partner.timezone)}`;
  } catch (e) {
    preview = (e as Error).message;
  }
  return (
    <Modal title={entry.title ? "약속 수정하기" : "새로운 약속"} close={close}>
      <form
        className="editor"
        onSubmit={async (e) => {
          e.preventDefault();
          setError("");
          try {
            let s = "",
              t = "";
            if (!draft.allDay) {
              s = localToUtc(draft.localStartDate, start, zone, ambiguity);
              t = localToUtc(draft.localEndDate, end, zone, ambiguity);
              if (t <= s)
                throw new Error("끝나는 시간이 시작 시간보다 늦어야 해요.");
            } else if (draft.localEndDate < draft.localStartDate)
              throw new Error("종료 날짜를 확인해주세요.");
            setBusy(true);
            await store.saveEvent({
              ...draft,
              title: draft.title.trim(),
              startsAtUtc: s,
              endsAtUtc: t,
              updatedBy: store.me.id,
            });
            close();
          } catch (e) {
            setError((e as Error).message);
          } finally {
            setBusy(false);
          }
        }}
      >
        <label>
          제목
          <input
            required
            maxLength={120}
            placeholder="함께할 시간의 이름"
            value={draft.title}
            onChange={(e) => setDraft({ ...draft, title: e.target.value })}
          />
        </label>
        <label>
          일정 종류
          <select
            value={draft.eventType}
            disabled={!!entry.title}
            onChange={(e) =>
              setDraft({
                ...draft,
                eventType: e.target.value as "shared" | "personal",
              })
            }
          >
            <option value="shared">우리의 일정</option>
            <option value="personal">나의 일정</option>
          </select>
        </label>
        <label className="check-label">
          <input
            type="checkbox"
            checked={draft.allDay}
            onChange={(e) => setDraft({ ...draft, allDay: e.target.checked })}
          />
          종일 일정
        </label>
        <div className="form-row">
          <label>
            시작 날짜
            <input
              required
              type="date"
              value={draft.localStartDate}
              onChange={(e) =>
                setDraft({ ...draft, localStartDate: e.target.value })
              }
            />
          </label>
          <label>
            종료 날짜
            <input
              required
              type="date"
              value={draft.localEndDate}
              onChange={(e) =>
                setDraft({ ...draft, localEndDate: e.target.value })
              }
            />
          </label>
        </div>
        {!draft.allDay && (
          <>
            <div className="form-row">
              <label>
                시작
                <input
                  required
                  type="time"
                  value={start}
                  onChange={(e) => setStart(e.target.value)}
                />
              </label>
              <label>
                종료
                <input
                  required
                  type="time"
                  value={end}
                  onChange={(e) => setEnd(e.target.value)}
                />
              </label>
            </div>
            <label>
              입력 기준 시간대
              <select
                value={zone}
                onChange={(e) =>
                  setDraft({ ...draft, inputTimezone: e.target.value })
                }
              >
                {Array.from(
                  new Set([store.me.timezone, store.partner.timezone]),
                ).map((z) => (
                  <option key={z}>{z}</option>
                ))}
              </select>
            </label>
            <p className="time-preview">{preview}</p>
            <label>
              서머타임 중복 시각
              <select
                value={ambiguity}
                onChange={(e) =>
                  setAmbiguity(e.target.value as typeof ambiguity)
                }
              >
                <option value="reject">중복 시각은 선택 후 저장</option>
                <option value="earlier">먼저 나타나는 시각</option>
                <option value="later">나중에 나타나는 시각</option>
              </select>
            </label>
          </>
        )}
        <label>
          메모
          <textarea
            rows={3}
            maxLength={4000}
            value={draft.notes}
            onChange={(e) => setDraft({ ...draft, notes: e.target.value })}
          />
        </label>
        {error && (
          <p role="alert" className="error">
            {error}
          </p>
        )}
        <button disabled={busy} className="primary">
          {busy ? "저장 중…" : "약속 저장하기"}
        </button>
      </form>
    </Modal>
  );
}
