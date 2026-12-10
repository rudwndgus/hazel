import { useEffect, useState } from "react";
import { DateTime } from "luxon";
import {
  Plus,
  ChevronLeft,
  ChevronRight,
  BookOpen,
  Trash2,
  Pencil,
} from "lucide-react";
import { useStore } from "../lib/store";
import { today } from "../lib/time";
import type { Diary as Entry } from "../types";
import { Modal } from "../components/Modal";
export const moods = ["행복", "설렘", "평온", "슬픔", "화남", "피곤함"];
const moodSymbols = ["☀", "♡", "✿", "☂", "ϟ", "☾"];
export function Diary() {
  const store = useStore();
  const { me, partner, data } = store;
  const [month, setMonth] = useState(
    DateTime.now().setZone(me.timezone).startOf("month"),
  );
  const [filter, setFilter] = useState("all");
  const [detail, setDetail] = useState<Entry | null>(null);
  const [editor, setEditor] = useState<Entry | null>(null);
  useEffect(() => store.setScope("diary", month.toFormat("yyyy-MM")), [month]);
  const entries = data.diaries
    .filter(
      (d) =>
        d.localDate.startsWith(month.toFormat("yyyy-MM")) &&
        (filter === "all" ||
          d.authorId === (filter === "me" ? me.id : partner.id)),
    )
    .sort(
      (a, b) =>
        b.localDate.localeCompare(a.localDate) ||
        b.createdAt.localeCompare(a.createdAt),
    );
  const create = () => {
    let draft: Partial<Entry> = {};
    try {
      draft = JSON.parse(
        localStorage.getItem(`hazel-draft:${store.demo ? "demo" : me.id}`) ||
          "{}",
      );
    } catch {}
    setEditor({
      id: crypto.randomUUID(),
      authorId: me.id,
      localDate: today(me.timezone),
      mood: "평온",
      title: "",
      content: "",
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      ...draft,
    });
  };
  return (
    <section className="page diary-page">
      <div className="page-heading">
        <span className="eyebrow">OUR LITTLE STORIES</span>
        <h1>우리의 일기장</h1>
        <p>하루하루 모아가는 우리 이야기</p>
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
      <div className="segmented diary-filter">
        {[
          ["all", "모두"],
          ["me", "나"],
          ["partner", "너"],
        ].map(([key, label]) => (
          <button
            key={key}
            aria-pressed={filter === key}
            onClick={() => setFilter(key)}
          >
            {label}
          </button>
        ))}
      </div>
      <button className="primary write-button" onClick={create}>
        <Plus size={17} />
        오늘의 이야기 남기기
      </button>
      <div className="diary-list">
        {entries.length ? (
          entries.map((entry) => (
            <button
              className="diary-entry"
              key={entry.id}
              onClick={() => setDetail(entry)}
            >
              <span className="date-stamp">
                <b>{Number(entry.localDate.slice(8))}</b>
                <small>
                  {DateTime.fromISO(entry.localDate)
                    .setLocale("ko")
                    .toFormat("ccc")}
                </small>
              </span>
              <span className="entry-body">
                <span className="entry-meta">
                  {entry.authorId === me.id ? me.name : partner.name}의 하루{" "}
                  <span>
                    {moodSymbols[moods.indexOf(entry.mood)]} {entry.mood}
                  </span>
                </span>
                <strong>{entry.title}</strong>
                <span className="excerpt">{entry.content}</span>
              </span>
            </button>
          ))
        ) : (
          <div className="empty">
            <BookOpen size={38} strokeWidth={1} />
            <h3>우리의 첫 페이지</h3>
            <p>
              아주 작은 일도 좋아요.
              <br />
              오늘의 마음을 한 줄 남겨볼까요?
            </p>
          </div>
        )}
      </div>
      {detail && (
        <Modal title="우리의 한 페이지" close={() => setDetail(null)}>
          <article className="diary-detail">
            <span className="eyebrow">
              {detail.localDate} ·{" "}
              {detail.authorId === me.id ? me.name : partner.name} ·{" "}
              {detail.mood}
            </span>
            <h2>{detail.title}</h2>
            <p>{detail.content}</p>
            {detail.authorId === me.id && (
              <div className="actions">
                <button
                  onClick={() => {
                    setEditor(detail);
                    setDetail(null);
                  }}
                >
                  <Pencil size={16} />
                  수정
                </button>
                <button
                  className="danger"
                  onClick={async () => {
                    if (confirm("이 일기를 삭제할까요?"))
                      try {
                        await store.removeDiary(detail.id);
                        setDetail(null);
                      } catch (e) {
                        store.setError((e as Error).message);
                      }
                  }}
                >
                  <Trash2 size={16} />
                  삭제
                </button>
              </div>
            )}
          </article>
        </Modal>
      )}
      {editor && <DiaryEditor entry={editor} close={() => setEditor(null)} />}
    </section>
  );
}
function DiaryEditor({ entry, close }: { entry: Entry; close: () => void }) {
  const store = useStore();
  const [draft, setDraft] = useState(entry);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const draftKey = `hazel-draft:${store.demo ? "demo" : store.me.id}`;
  useEffect(() => {
    try {
      localStorage.setItem(draftKey, JSON.stringify(draft));
    } catch {}
  }, [draft]);
  return (
    <Modal title="오늘의 이야기" close={close}>
      <form
        className="editor"
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          try {
            await store.saveDiary({
              ...draft,
              title: draft.title.trim(),
              updatedAt: new Date().toISOString(),
            });
            localStorage.removeItem(draftKey);
            close();
          } catch (e) {
            setError((e as Error).message);
          } finally {
            setBusy(false);
          }
        }}
      >
        <label>
          날짜
          <input
            type="date"
            required
            value={draft.localDate}
            onChange={(e) => setDraft({ ...draft, localDate: e.target.value })}
          />
        </label>
        <fieldset>
          <legend>오늘의 마음</legend>
          <div className="mood-grid">
            {moods.map((m, i) => (
              <button
                type="button"
                key={m}
                aria-pressed={draft.mood === m}
                onClick={() => setDraft({ ...draft, mood: m })}
              >
                <b>{moodSymbols[i]}</b>
                {m}
              </button>
            ))}
          </div>
        </fieldset>
        <label>
          제목
          <input
            required
            maxLength={120}
            placeholder="오늘은 어떤 하루였나요?"
            value={draft.title}
            onChange={(e) => setDraft({ ...draft, title: e.target.value })}
          />
        </label>
        <label>
          이야기
          <textarea
            required
            rows={9}
            maxLength={20000}
            placeholder="너에게 들려주고 싶은 오늘의 순간…"
            value={draft.content}
            onChange={(e) => setDraft({ ...draft, content: e.target.value })}
          />
        </label>
        <small className="muted">
          작성 중인 내용은 이 브라우저에 임시 저장돼요.
        </small>
        {error && (
          <p role="alert" className="error">
            {error}
          </p>
        )}
        <button disabled={busy} className="primary">
          {busy ? "저장 중…" : "이야기 저장하기"}
        </button>
      </form>
    </Modal>
  );
}
