import { useEffect, useState } from "react";
import { DateTime } from "luxon";
import {
  ChevronLeft,
  ChevronRight,
  Plus,
  CalendarDays,
  Bell,
  Users,
  User,
  Clock3,
  AlignLeft,
  ChevronDown,
  Pencil,
  Trash2,
} from "lucide-react";
import { useSearchParams } from "react-router-dom";
import { useStore } from "../lib/store";
import { eventOnDate, formatMoment, localToUtc, today } from "../lib/time";
import type { CalendarEvent, Memory } from "../types";
import { Modal } from "../components/Modal";
import { cityName, userMessage } from "../lib/labels";
import { useMemories } from "../lib/memories";
import {
  MemoryCard,
  MemoryDetail,
  MemoryEditor,
  RecordMark,
  deleteMemory,
} from "./Memories";

const reminderLabels: Record<string, string> = {
  "1440": "하루 전",
  "180": "3시간 전",
  "60": "1시간 전",
  "30": "30분 전",
  "10": "10분 전",
  "0": "시작할 때",
};
const modes = ["달력", "다가오는 날", "우리의 기록"] as const;
function eventStart(event: CalendarEvent) {
  return event.allDay
    ? DateTime.fromISO(event.localStartDate, {
        zone: event.inputTimezone,
      }).toMillis()
    : Date.parse(event.startsAtUtc);
}
function eventEnd(event: CalendarEvent) {
  return event.allDay
    ? DateTime.fromISO(event.localEndDate, { zone: event.inputTimezone })
        .plus({ days: 1 })
        .toMillis()
    : Date.parse(event.endsAtUtc);
}
export function Calendar() {
  const store = useStore(),
    { data, me, partner } = store;
  const [params, setParams] = useSearchParams(),
    linkedDate = params.get("date"),
    linkedEvent = params.get("event"),
    linkedPhoto = params.get("photo");
  const managePhotos = params.get("photos") === "mine";
  const current = today(me.timezone);
  const [selected, setSelected] = useState(current);
  const [month, setMonth] = useState(
    DateTime.fromISO(current).startOf("month"),
  );
  const [mode, setMode] = useState<(typeof modes)[number]>("달력");
  const [pages, setPages] = useState(24),
    [horizon, setHorizon] = useState(3);
  const [filter, setFilter] = useState("모두");
  const [editor, setEditor] = useState<CalendarEvent | null>(null);
  const [writing, setWriting] = useState<{
    date: string;
    event?: CalendarEvent;
    entry?: Memory;
  } | null>(null);
  const [open, setOpen] = useState("");
  const [clock, setClock] = useState(Date.now());
  const monthKey = month.toFormat("yyyy-MM");
  const memories = useMemories(
    monthKey,
    pages,
    mode === "달력",
    mode !== "다가오는 날",
  );
  const records = memories.records;
  const entries = data.events
    .filter((event) =>
      mode === "다가오는 날"
        ? (event.completionStatus ?? "pending") === "pending" &&
          eventEnd(event) > clock &&
          eventStart(event) <
            DateTime.fromISO(current, { zone: me.timezone })
              .startOf("month")
              .plus({ months: horizon })
              .toMillis()
        : eventOnDate(event, selected, me.timezone),
    )
    .sort(
      (a, b) =>
        (mode === "달력" ? Number(b.allDay) - Number(a.allDay) : 0) ||
        eventStart(a) - eventStart(b) ||
        a.title.localeCompare(b.title, "ko") ||
        a.id.localeCompare(b.id),
    );
  const detail = records.find((record) => record.id === open);
  useEffect(() => {
    store.setScope(
      "calendar",
      mode === "다가오는 날" ? current.slice(0, 7) : monthKey,
      mode === "다가오는 날" ? horizon : 1,
    );
  }, [monthKey, mode, horizon, current]);
  useEffect(() => {
    const interval = setInterval(() => setClock(Date.now()), 30000);
    return () => clearInterval(interval);
  }, []);
  useEffect(() => {
    if (
      !linkedDate ||
      !/^\d{4}-\d{2}-\d{2}$/.test(linkedDate) ||
      !DateTime.fromISO(linkedDate).isValid
    )
      return;
    setSelected(linkedDate);
    setMonth(DateTime.fromISO(linkedDate).startOf("month"));
    setMode("달력");
    if (linkedPhoto) {
      setOpen(linkedPhoto);
      setFilter("모두");
    }
  }, [linkedDate, linkedEvent, linkedPhoto]);
  useEffect(() => {
    if (!linkedEvent) return;
    const target = data.events.find((event) => event.id === linkedEvent);
    if (target) {
      const date = target.allDay
        ? target.localStartDate
        : DateTime.fromISO(target.startsAtUtc).setZone(me.timezone).toISODate();
      if (date && date !== selected) {
        setSelected(date);
        setMonth(DateTime.fromISO(date).startOf("month"));
        return;
      }
    }
    document
      .getElementById("event-" + linkedEvent)
      ?.scrollIntoView({ block: "nearest" });
  }, [linkedEvent, data.events, selected]);
  useEffect(() => {
    if (managePhotos) {
      setMode("우리의 기록");
      setFilter("나");
    }
  }, [managePhotos]);
  const select = (date: string) => {
    if (linkedEvent || linkedDate) setParams({});
    setSelected(date);
    setMonth(DateTime.fromISO(date).startOf("month"));
  };
  const shift = (delta: number) => {
    const next = month.plus({ months: delta });
    select(next.toISODate()!);
    setPages(24);
  };
  const create = () =>
    setEditor({
      id: crypto.randomUUID(),
      createdBy: me.id,
      ownerId: me.id,
      eventType: "shared",
      title: "",
      allDay: false,
      localStartDate: mode === "다가오는 날" ? current : selected,
      localEndDate: mode === "다가오는 날" ? current : selected,
      startsAtUtc: "",
      endsAtUtc: "",
      inputTimezone: me.timezone,
      notes: "",
      updatedBy: me.id,
    });
  const visibleRecords = records.filter((record) =>
    mode === "우리의 기록"
      ? record.localDate.startsWith(monthKey) &&
        record.localDate <= current &&
        (filter === "모두" ||
          (record.authorId === me.id) === (filter === "나")) &&
        (!managePhotos || record.photoIds.length > 0)
      : record.localDate === selected,
  );
  const eventOrder = new Map(entries.map((event, index) => [event.id, index]));
  const linked = visibleRecords
    .filter((record) => record.eventId)
    .sort(
      (a, b) =>
        (eventOrder.get(a.eventId) ?? entries.length) -
          (eventOrder.get(b.eventId) ?? entries.length) ||
        a.eventId.localeCompare(b.eventId) ||
        a.createdAt.localeCompare(b.createdAt),
    );
  const journals = visibleRecords.filter((record) => !record.eventId);
  const renderRecord = (record: Memory) => (
    <MemoryCard
      key={record.id}
      record={record}
      onOpen={() => setOpen(record.id)}
    />
  );
  const start = month.minus({ days: month.weekday % 7 });
  const days = Array.from({ length: 42 }, (_, i) => start.plus({ days: i }));
  const past = selected < current;
  const canWrite = selected <= current;
  return (
    <section className="page calendar-page">
      <div className="page-heading">
        <h1>우리의 달력</h1>
      </div>
      <div className="segmented calendar-modes" aria-label="달력 보기">
        {modes.map((value) => (
          <button
            key={value}
            aria-pressed={mode === value}
            onClick={() => {
              setMode(value);
              setOpen("");
              setPages(24);
              if (managePhotos) setParams({});
              if (value === "우리의 기록" && monthKey > current.slice(0, 7))
                select(current);
            }}
          >
            {value}
          </button>
        ))}
      </div>
      {mode !== "다가오는 날" && (
        <div className={mode === "달력" ? "paper-calendar" : "timeline-month"}>
          <div className="month-picker">
            <button aria-label="이전 달" onClick={() => shift(-1)}>
              <ChevronLeft size={20} />
            </button>
            <h2>{month.toFormat("yyyy년 M월")}</h2>
            <button
              aria-label="다음 달"
              disabled={
                mode === "우리의 기록" && monthKey >= current.slice(0, 7)
              }
              onClick={() => shift(1)}
            >
              <ChevronRight size={20} />
            </button>
          </div>
          {mode === "달력" && (
            <>
              <button className="today-button" onClick={() => select(current)}>
                오늘로
              </button>
              <div className="calendar-grid weekdays">
                {["일", "월", "화", "수", "목", "금", "토"].map((day) => (
                  <span key={day}>{day}</span>
                ))}
              </div>
              <div className="calendar-grid">
                {days.map((day) => {
                  const date = day.toISODate()!,
                    events = data.events.filter((event) =>
                      eventOnDate(event, date, me.timezone),
                    );
                  const daily = records.filter(
                    (record) => record.localDate === date,
                  );
                  const linkedCount = daily.filter(
                    (record) => record.eventId,
                  ).length;
                  const journalCount = daily.length - linkedCount;
                  return (
                    <button
                      key={date}
                      aria-pressed={date === selected}
                      aria-current={date === current ? "date" : undefined}
                      aria-label={[
                        date,
                        events.length && `일정 ${events.length}개`,
                        linkedCount && `연결된 일기 ${linkedCount}개`,
                        journalCount && `일기 ${journalCount}개`,
                      ]
                        .filter(Boolean)
                        .join(", ")}
                      className={`${day.month !== month.month ? "other-month" : ""} ${date === current ? "is-today" : ""}`}
                      onClick={() => select(date)}
                    >
                      <span>{day.day}</span>
                      <span className="day-marks" aria-hidden="true">
                        {!!events.length && <i className="schedule-mark" />}
                        {!!linkedCount && <RecordMark linked />}
                        {!!journalCount && <RecordMark linked={false} />}
                      </span>
                    </button>
                  );
                })}
              </div>
              <div className="calendar-key">
                <span>
                  <i className="schedule-mark" />
                  일정
                </span>
                <span>
                  <RecordMark linked />
                  연결된 일기
                </span>
                <span>
                  <RecordMark linked={false} />
                  일기
                </span>
              </div>
            </>
          )}
        </div>
      )}
      {mode === "우리의 기록" ? (
        <>
          {managePhotos ? (
            <div className="section-heading">
              <h2>사진이 있는 내 기록</h2>
              <button className="small-button" onClick={() => setParams({})}>
                필터 해제
              </button>
            </div>
          ) : (
            <div className="segmented memory-filters" aria-label="기록 작성자">
              {["모두", "나", "너"].map((value) => (
                <button
                  key={value}
                  aria-pressed={filter === value}
                  onClick={() => setFilter(value)}
                >
                  {value}
                </button>
              ))}
            </div>
          )}
          <div className="memory-timeline">
            {visibleRecords.slice(0, pages).map(renderRecord)}
            {!visibleRecords.length && (
              <p className="empty small">이달에 남긴 기록이 없어요.</p>
            )}
          </div>
          {records.length > pages && (
            <button
              className="full-button"
              onClick={() => setPages((value) => value + 24)}
            >
              기록 더 보기
            </button>
          )}
          <button
            className="primary new-memory"
            onClick={() =>
              setWriting({ date: selected > current ? current : selected })
            }
          >
            <Plus size={17} /> 새 기록
          </button>
        </>
      ) : (
        <>
          <div className="section-heading calendar-selection">
            <h2>
              {mode === "다가오는 날"
                ? "다가오는 일정"
                : DateTime.fromISO(selected)
                    .setLocale("ko")
                    .toFormat("M월 d일 cccc")}
            </h2>
            <div className="actions date-actions">
              {mode === "달력" && canWrite && (
                <button
                  className="small-button record-action"
                  onClick={() => setWriting({ date: selected })}
                >
                  <Plus size={15} /> 기록
                </button>
              )}
              <button
                aria-label="일정 추가"
                className="small-button"
                onClick={create}
              >
                <Plus size={15} /> 일정
              </button>
            </div>
          </div>
          {mode === "달력" && entries.length > 0 && (
            <h3 className="day-group">
              <i className="schedule-mark" />
              일정 <small>{entries.length}</small>
            </h3>
          )}
          <div className="event-list">
            {entries.map((event) => {
              const status = event.completionStatus ?? "pending",
                elapsed = eventEnd(event) <= clock;
              const editable =
                event.eventType === "shared" || event.ownerId === me.id;
              const both = event.eventType === "shared";
              const participants = both
                ? `${me.name} · ${partner.name}`
                : event.ownerId === me.id
                  ? me.name
                  : partner.name;
              const creator = data.people.find((p) => p.id === event.createdBy);
              const eventDay = event.allDay
                ? event.localStartDate
                : DateTime.fromISO(event.startsAtUtc)
                    .setZone(me.timezone)
                    .toISODate()!;
              const difference = DateTime.fromISO(eventDay).diff(
                DateTime.fromISO(current),
                "days",
              ).days;
              const countdown =
                difference > 0
                  ? `D-${difference}`
                  : eventStart(event) <= clock
                    ? "진행 중"
                    : `오늘 · ${Math.max(1, Math.ceil((eventStart(event) - clock) / 60000))}분 전`;
              return (
                <div key={event.id}>
                  <article
                    id={"event-" + event.id}
                    className={`event-item ${elapsed || (past && mode === "달력") ? "past-event" : "future-event"} ${event.id === linkedEvent ? "highlight-event" : ""}`}
                  >
                    <small>
                      {both ? "우리의 일정" : "개인 일정"} · {participants}
                      {creator ? ` · ${creator.name} 작성` : ""}
                    </small>
                    <h3>{event.title}</h3>
                    {mode === "다가오는 날" && (
                      <p className="countdown">{countdown}</p>
                    )}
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
                          {cityName(me.city)} ·{" "}
                          {formatMoment(event.startsAtUtc, me.timezone)} ~{" "}
                          {formatMoment(event.endsAtUtc, me.timezone)}
                        </p>
                        <p className="muted">
                          {cityName(partner.city)} ·{" "}
                          {formatMoment(event.startsAtUtc, partner.timezone)} ~{" "}
                          {formatMoment(event.endsAtUtc, partner.timezone)}
                        </p>
                      </>
                    )}
                    {!!event.reminderPreferences?.length && (
                      <p className="muted">
                        알림 ·{" "}
                        {event.reminderPreferences
                          .map((value) => reminderLabels[value])
                          .join(" · ")}
                        {event.allDay
                          ? ` · ${event.reminderClock || "09:00"} (${event.inputTimezone === me.timezone ? cityName(me.city) : cityName(partner.city)} 기준)`
                          : ""}
                      </p>
                    )}
                    {event.notes && (
                      <p className="event-notes">{event.notes}</p>
                    )}
                    <div className="event-footer">
                      {mode === "달력" &&
                        (canWrite || status !== "pending") &&
                        (editable ? (
                          <label className="event-status">
                            <span>일정 상태</span>
                            <select
                              value={status}
                              onChange={async (e) => {
                                try {
                                  await store.saveEvent({
                                    ...event,
                                    completionStatus: e.target
                                      .value as CalendarEvent["completionStatus"],
                                  });
                                } catch (error) {
                                  store.setError(userMessage(error));
                                }
                              }}
                            >
                              <option value="pending">완료 여부 미정</option>
                              <option value="completed">완료</option>
                              <option value="cancelled">취소</option>
                            </select>
                          </label>
                        ) : (
                          <small>
                            {status === "completed"
                              ? "완료"
                              : status === "cancelled"
                                ? "취소"
                                : "완료 여부 미정"}
                          </small>
                        ))}
                      {mode === "달력" && canWrite && (
                        <button
                          className="small-button record-action"
                          onClick={() => setWriting({ event, date: selected })}
                        >
                          이날의 기록 남기기
                        </button>
                      )}
                    </div>
                    {editable && (
                      <div className="actions">
                        <button onClick={() => setEditor(event)}>
                          <Pencil size={15} />
                          수정
                        </button>
                        <button
                          className="danger"
                          onClick={async () => {
                            if (
                              confirm(
                                "이 일정을 삭제할까요? 연결된 기록과 사진은 그대로 남아요.",
                              )
                            )
                              try {
                                await store.removeEvent(event.id);
                              } catch (e) {
                                store.setError(userMessage(e));
                              }
                          }}
                        >
                          <Trash2 size={15} />
                          삭제
                        </button>
                      </div>
                    )}
                  </article>
                </div>
              );
            })}
            {!entries.length &&
              (mode === "다가오는 날" || !visibleRecords.length) && (
                <div className="empty small">
                  <CalendarDays size={24} strokeWidth={1} />
                  <p>
                    {mode === "다가오는 날"
                      ? "이 기간에 예정된 일정이 없어요."
                      : "등록된 일정이 없어요."}
                  </p>
                </div>
              )}
          </div>
          {mode === "달력" && linked.length > 0 && (
            <section className="linked-records">
              <h3 className="day-group">
                <RecordMark linked />
                일정에 연결된 일기 <small>{linked.length}</small>
              </h3>
              {linked.map(renderRecord)}
            </section>
          )}
          {mode === "달력" && journals.length > 0 && (
            <section className="daily-journals">
              <h3 className="day-group">
                <RecordMark linked={false} />
                일기 <small>{journals.length}</small>
              </h3>
              {journals.map(renderRecord)}
            </section>
          )}
          {mode === "다가오는 날" && (
            <button
              className="full-button"
              onClick={() => setHorizon((value) => value + 3)}
            >
              이후 일정 더 보기
            </button>
          )}
        </>
      )}
      {memories.error && (
        <p role="alert" className="error">
          {memories.error}
        </p>
      )}
      {editor && <EventEditor entry={editor} close={() => setEditor(null)} />}
      {detail && !writing && (
        <MemoryDetail
          record={detail}
          close={() => {
            setOpen("");
            if (linkedPhoto) setParams({}, { replace: true });
          }}
          edit={() => setWriting({ entry: detail, date: detail.localDate })}
          remove={async () =>
            store.demo
              ? memories.writeLocal(detail, true)
              : deleteMemory(store, detail.id)
          }
        />
      )}
      {writing && (
        <MemoryEditor
          key={writing.entry?.id ?? "new"}
          {...writing}
          events={data.events}
          close={() => setWriting(null)}
          writeLocal={memories.writeLocal}
        />
      )}
    </section>
  );
}

export function EventEditor({
  onSaved,
  entry,
  close,
}: {
  onSaved?: (id: string, date: string) => void;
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
  const [fixedEnd, setFixedEnd] = useState(!!entry.title && !onSaved);
  function shiftStart(date: string, time: string, minutes = 60) {
    setStart(time);
    // Use wall-clock arithmetic here. Resolve DST only with the selected zone on save.
    const finish = DateTime.fromISO(`${date}T${time}`, { zone: "UTC" }).plus({
      minutes,
    });
    if (!fixedEnd && finish.isValid && !draft.allDay) {
      setEnd(finish.toFormat("HH:mm"));
      setDraft({
        ...draft,
        localStartDate: date,
        localEndDate: finish.toISODate()!,
      });
    } else {
      setDraft({
        ...draft,
        localStartDate: date,
        localEndDate:
          draft.localStartDate === draft.localEndDate ||
          draft.localEndDate < date
            ? date
            : draft.localEndDate,
      });
    }
  }
  const [duration, setDuration] = useState(60);
  const reminders = draft.reminderPreferences ?? [];
  const [ambiguity, setAmbiguity] = useState<"reject" | "earlier" | "later">(
    "reject",
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const repeatedTime = [
    [draft.localStartDate, start],
    [draft.localEndDate, end],
    ...(draft.allDay && draft.reminderPreferences?.length
      ? [[draft.localStartDate, draft.reminderClock || "09:00"]]
      : []),
  ].some(
    ([date, time]) =>
      DateTime.fromISO(`${date}T${time}`, { zone }).getPossibleOffsets()
        .length > 1,
  );
  const offsetLabels = reminderLabels;
  let preview = "";
  try {
    const utc = localToUtc(draft.localStartDate, start, zone, ambiguity);
    preview = `${cityName(store.me.city)} ${formatMoment(utc, store.me.timezone)} / ${cityName(store.partner.city)} ${formatMoment(utc, store.partner.timezone)}`;
  } catch (e) {
    preview = userMessage(e);
  }
  return (
    <Modal
      title={entry.title && !onSaved ? "일정 수정" : "일정 추가"}
      close={close}
    >
      <form
        className="editor event-compose"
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
                throw new Error("종료 시간을 시작 시간 뒤로 정해주세요.");
            } else if (draft.localEndDate < draft.localStartDate)
              throw new Error("종료 날짜는 시작 날짜보다 빠를 수 없어요.");
            const reminderBaseUtc =
              draft.allDay && draft.reminderPreferences?.length
                ? localToUtc(
                    draft.localStartDate,
                    draft.reminderClock || "09:00",
                    zone,
                    ambiguity,
                  )
                : s;
            setBusy(true);
            await store.saveEvent({
              ...draft,
              title: draft.title.trim(),
              startsAtUtc: s,
              endsAtUtc: t,
              reminderBaseUtc,
              updatedBy: store.me.id,
            });
            onSaved?.(draft.id, draft.localStartDate);
            close();
          } catch (e) {
            setError(userMessage(e));
          } finally {
            setBusy(false);
          }
        }}
      >
        <div className="event-kind" role="group" aria-label="일정 종류">
          {(["shared", "personal"] as const).map((kind) => (
            <button
              key={kind}
              type="button"
              disabled={!!entry.title && !onSaved && draft.eventType !== kind}
              aria-pressed={draft.eventType === kind}
              onClick={() => setDraft({ ...draft, eventType: kind })}
            >
              {kind === "shared" ? <Users size={16} /> : <User size={16} />}
              {kind === "shared" ? "우리의 일정" : "나의 일정"}
            </button>
          ))}
        </div>
        <input
          aria-label="제목"
          className="event-title-input"
          required
          pattern=".*\S.*"
          maxLength={120}
          placeholder="어떤 일정인가요?"
          value={draft.title}
          onChange={(e) => setDraft({ ...draft, title: e.target.value })}
        />
        <div className="event-when">
          <label className="check-label day-toggle">
            <CalendarDays size={17} />
            종일 일정
            <input
              type="checkbox"
              checked={draft.allDay}
              onChange={(e) => {
                const allDay = e.target.checked;
                const finish = DateTime.fromISO(
                  draft.localStartDate + "T" + start,
                  { zone: "UTC" },
                ).plus({ minutes: duration });
                setDraft({
                  ...draft,
                  allDay,
                  localEndDate: fixedEnd
                    ? draft.localEndDate
                    : allDay
                      ? draft.localStartDate
                      : (finish.toISODate() ?? draft.localStartDate),
                });
              }}
            />
          </label>
          {(["시작", "종료"] as const).map((label, i) => (
            <div className="event-date-line" key={label}>
              <span>{label}</span>
              <input
                aria-label={label + " 날짜"}
                required
                type="date"
                value={i ? draft.localEndDate : draft.localStartDate}
                min={i ? draft.localStartDate : undefined}
                onChange={(e) => {
                  if (i) {
                    setFixedEnd(true);
                    setDraft({ ...draft, localEndDate: e.target.value });
                  } else shiftStart(e.target.value, start, duration);
                }}
              />
              {!draft.allDay && (
                <input
                  aria-label={label}
                  required
                  type="time"
                  value={i ? end : start}
                  onChange={(e) => {
                    if (i) {
                      setFixedEnd(true);
                      setEnd(e.target.value);
                    } else
                      shiftStart(
                        draft.localStartDate,
                        e.target.value,
                        duration,
                      );
                  }}
                />
              )}
            </div>
          ))}
          {!draft.allDay && (
            <div
              className="duration-presets"
              aria-label="일정 길이"
              role="group"
            >
              {[30, 60, 120].map((minutes) => (
                <button
                  type="button"
                  key={minutes}
                  aria-pressed={!fixedEnd && duration === minutes}
                  onClick={() => {
                    const finish = DateTime.fromISO(
                      draft.localStartDate + "T" + start,
                      { zone: "UTC" },
                    ).plus({ minutes });
                    if (!finish.isValid) return;
                    setFixedEnd(false);
                    setDuration(minutes);
                    setEnd(finish.toFormat("HH:mm"));
                    setDraft({ ...draft, localEndDate: finish.toISODate()! });
                  }}
                >
                  {minutes === 30 ? "30분" : minutes / 60 + "시간"}
                </button>
              ))}
            </div>
          )}
          <label className="event-zone">
            <Clock3 size={15} />
            시간 기준
            <select
              value={zone}
              onChange={(e) =>
                setDraft({ ...draft, inputTimezone: e.target.value })
              }
            >
              {Array.from(
                new Set([zone, store.me.timezone, store.partner.timezone]),
              ).map((z) => (
                <option key={z} value={z}>
                  {z === store.me.timezone
                    ? cityName(store.me.city)
                    : z === store.partner.timezone
                      ? cityName(store.partner.city)
                      : z}
                </option>
              ))}
            </select>
          </label>
          {!draft.allDay && <p className="event-preview">{preview}</p>}
        </div>
        <details className="event-extra">
          <summary>
            <Bell size={16} />
            일정 알림{" "}
            <span>
              {reminders.length
                ? reminders.map((k) => offsetLabels[k]).join(" · ")
                : "알림 없음"}
            </span>
            <ChevronDown size={15} />
          </summary>
          <div className="alarm-pills">
            {["", "0", "10", "30", "60", "180", "1440"].map((value) => (
              <button
                key={value}
                type="button"
                aria-pressed={
                  value ? reminders.includes(value) : !reminders.length
                }
                onClick={() =>
                  setDraft({
                    ...draft,
                    reminderPreferences: !value
                      ? []
                      : reminders.includes(value)
                        ? reminders.filter((x) => x !== value)
                        : [...reminders, value],
                  })
                }
              >
                {offsetLabels[value] || "알림 없음"}
              </button>
            ))}
          </div>
          {draft.allDay && !!reminders.length && (
            <label>
              종일 일정의 기준 시각
              <input
                type="time"
                required
                value={draft.reminderClock || "09:00"}
                onChange={(e) =>
                  setDraft({ ...draft, reminderClock: e.target.value })
                }
              />
            </label>
          )}
        </details>
        {repeatedTime && (
          <label>
            시간 선택
            <select
              value={ambiguity}
              onChange={(e) => setAmbiguity(e.target.value as typeof ambiguity)}
            >
              <option value="reject">시간을 골라주세요</option>
              <option value="earlier">첫 번째 시각</option>
              <option value="later">두 번째 시각</option>
            </select>
          </label>
        )}
        <details className="event-extra" open={!!entry.notes}>
          <summary>
            <AlignLeft size={16} />
            추가 내용 <span>{draft.notes ? "작성됨" : "선택"}</span>
            <ChevronDown size={15} />
          </summary>
          <textarea
            aria-label="추가 내용"
            placeholder="장소나 챙길 것을 적어두세요"
            rows={3}
            maxLength={4000}
            value={draft.notes}
            onChange={(e) => setDraft({ ...draft, notes: e.target.value })}
          />
        </details>
        <div className="event-save">
          {error && (
            <p role="alert" className="error">
              {error}
            </p>
          )}
          <button disabled={busy} className="primary">
            {busy ? "저장 중…" : "일정 저장"}
          </button>
        </div>
      </form>
    </Modal>
  );
}
