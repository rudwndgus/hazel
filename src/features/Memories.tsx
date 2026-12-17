import { useEffect, useRef, useState } from "react";
import {
  BookOpen,
  Heart,
  ImagePlus,
  X,
  ChevronLeft,
  ChevronRight,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import type { CalendarEvent, Memory } from "../types";
import { Modal } from "../components/Modal";
import { compressPhoto, memoryRequest } from "../lib/memories";
import { useStore } from "../lib/store";
import { userMessage } from "../lib/labels";
import { today } from "../lib/time";

const moods = [
  "좋았어요",
  "편안했어요",
  "설렜어요",
  "힘들었어요",
  "그저 그랬어요",
];
type Attachment = { id: string; blob?: Blob; preview?: string };
const photoPath = (id: string) => "/v1/memories/photos/" + id;
const recordPath = (id: string) => "/v1/memories/" + id;

function Photo({
  id,
  full = false,
  onOpen,
}: {
  id: string;
  full?: boolean;
  onOpen?: () => void;
}) {
  const store = useStore();
  const frame = useRef<HTMLDivElement>(null);
  const [source, setSource] = useState(""),
    [error, setError] = useState(false),
    [retry, setRetry] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    let active = true,
      url = "";
    setSource("");
    setError(false);
    async function load() {
      try {
        const response = await memoryRequest(store, photoPath(id), {
          signal: AbortSignal.any([
            controller.signal,
            AbortSignal.timeout(20000),
          ]),
        });
        const blob = await response.blob();
        if (active) {
          url = URL.createObjectURL(blob);
          setSource(url);
        }
      } catch {
        if (active) setError(true);
      }
    }
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          observer.disconnect();
          void load();
        }
      },
      { rootMargin: "100px" },
    );
    if (full) void load();
    else observer.observe(frame.current!);
    return () => {
      active = false;
      controller.abort();
      observer.disconnect();
      if (url) URL.revokeObjectURL(url);
    };
  }, [id, store.user?.uid, store.coupleId, retry, full]);
  return (
    <div
      ref={frame}
      className={full ? "memory-image full-photo" : "memory-image"}
    >
      {source ? (
        onOpen ? (
          <button
            type="button"
            className="photo-zoom-button"
            aria-label="사진 크게 보기"
            onClick={onOpen}
          >
            <img src={source} alt="기록에 담긴 사진" draggable={false} />
          </button>
        ) : (
          <img src={source} alt="기록에 담긴 사진" draggable={false} />
        )
      ) : error ? (
        <button type="button" onClick={() => setRetry((i) => i + 1)}>
          사진 다시 불러오기
        </button>
      ) : (
        <span role="status">사진 불러오는 중</span>
      )}
      {full && source && (
        <a className="small-button" href={source} download={id}>
          사진 저장
        </a>
      )}
    </div>
  );
}
function Photos({
  ids,
  onOpen,
}: {
  ids: string[];
  onOpen?: (index: number) => void;
}) {
  if (!ids.length) return null;
  return (
    <div className={`memory-photos photo-count-${ids.length}`}>
      {ids.map((id, index) => (
        <div className="photo-tile" key={id}>
          <Photo id={id} onOpen={onOpen ? () => onOpen(index) : undefined} />
        </div>
      ))}
    </div>
  );
}
export function MemoryCard({
  record,
  onOpen,
}: {
  record: Memory;
  onOpen: () => void;
}) {
  const store = useStore();
  const author = store.data.people.find((p) => p.id === record.authorId);
  return (
    <article className="memory-card">
      <div className="memory-byline">
        <span
          className={`memory-avatar avatar-${author?.avatar === 1 ? "rose" : "fern"}`}
          aria-hidden
        />
        <strong>{author?.name || "작성자"}</strong>
        <time>{record.localDate}</time>
        {record.mood && <small>{record.mood}</small>}
      </div>
      <button className="memory-title" onClick={onOpen}>
        {record.title ||
          (record.eventTitle ? record.eventTitle + " 기록" : "이날의 기록")}
      </button>
      <Photos ids={record.photoIds} onOpen={onOpen} />
      {record.content && <p className="memory-excerpt">{record.content}</p>}
      {record.eventTitle && (
        <small className="memory-link">
          <Heart size={13} />
          {record.eventTitle} · {record.eventDate}
        </small>
      )}
    </article>
  );
}

export function MemoryDetail({
  record,
  close,
  edit,
  remove,
}: {
  record: Memory;
  close: () => void;
  edit: () => void;
  remove: () => Promise<void>;
}) {
  const { me } = useStore();
  const [index, setIndex] = useState<number | null>(null),
    [zoom, setZoom] = useState(1);
  const [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  const touch = useRef<number | null>(null);
  const switchPhoto = (delta: number) => {
    setZoom(1);
    setIndex(
      (current) =>
        ((current ?? 0) + delta + record.photoIds.length) %
        record.photoIds.length,
    );
  };
  if (index !== null)
    return (
      <Modal
        fullScreen
        title={`사진 ${index + 1} / ${record.photoIds.length}`}
        close={() => {
          setIndex(null);
          setZoom(1);
        }}
      >
        <div
          className="photo-viewer"
          onTouchStart={(e) => {
            touch.current = e.touches[0].clientX;
          }}
          onTouchEnd={(e) => {
            const start = touch.current;
            touch.current = null;
            if (start === null || zoom > 1) return;
            const dx = e.changedTouches[0].clientX - start;
            if (Math.abs(dx) > 52) switchPhoto(dx > 0 ? -1 : 1);
          }}
        >
          <div style={{ width: `${zoom * 100}%` }}>
            <Photo
              key={record.photoIds[index]}
              id={record.photoIds[index]}
              full
            />
          </div>
        </div>
        <div className="actions photo-tools">
          <button
            aria-label="이전 사진"
            disabled={record.photoIds.length === 1}
            onClick={() => switchPhoto(-1)}
          >
            <ChevronLeft />
          </button>
          <button
            aria-label="사진 축소"
            disabled={zoom === 1}
            onClick={() => setZoom((value) => value - 0.5)}
          >
            <ZoomOut />
          </button>
          <button
            aria-label="사진 확대"
            disabled={zoom === 3}
            onClick={() => setZoom((value) => value + 0.5)}
          >
            <ZoomIn />
          </button>
          <button
            aria-label="다음 사진"
            disabled={record.photoIds.length === 1}
            onClick={() => switchPhoto(1)}
          >
            <ChevronRight />
          </button>
        </div>
      </Modal>
    );
  return (
    <Modal title={record.title || "이날의 기록"} close={close}>
      <div className="memory-detail">
        <MemoryCard
          record={record}
          onOpen={() => {
            if (record.photoIds.length) setIndex(0);
          }}
        />
        {record.content && <p className="memory-body">{record.content}</p>}
        {me.id === record.authorId && (
          <div className="actions">
            <button onClick={edit} disabled={busy}>
              기록 수정
            </button>
            <button
              className="danger"
              disabled={busy}
              onClick={async () => {
                if (!confirm("이 기록과 사진을 삭제할까요?")) return;
                setBusy(true);
                try {
                  await remove();
                  close();
                } catch (e) {
                  setError(userMessage(e));
                } finally {
                  setBusy(false);
                }
              }}
            >
              기록 삭제
            </button>
          </div>
        )}
        {error && <p role="alert">{error}</p>}
      </div>
    </Modal>
  );
}

export function MemoryEditor({
  entry,
  date,
  event,
  events,
  close,
  writeLocal,
  initialTitle = "",
  onSaved,
}: {
  initialTitle?: string;
  onSaved?: (id: string, date: string) => void;
  entry?: Memory;
  date: string;
  event?: CalendarEvent;
  events: CalendarEvent[];
  close: () => void;
  writeLocal: (record: Memory) => void;
}) {
  const store = useStore();
  const [draft, setDraft] = useState<Memory>(
    () =>
      entry ?? {
        id: crypto.randomUUID(),
        authorId: store.me.id,
        authorTimezone: store.me.timezone,
        localDate: date,
        title: initialTitle,
        content: "",
        mood: "",
        eventId: event?.id ?? "",
        eventTitle: event?.title ?? "",
        eventDate: event?.localStartDate ?? "",
        photoIds: [],
        createdAt: new Date().toISOString(),
      },
  );
  const [attachments, setAttachments] = useState<Attachment[]>(() =>
    draft.photoIds.map((id) => ({ id })),
  );
  const urls = useRef(new Set<string>()),
    alive = useRef(true);
  const [progress, setProgress] = useState(""),
    [error, setError] = useState("");
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
      urls.current.forEach((url) => URL.revokeObjectURL(url));
    };
  }, []);
  const patch = (next: Partial<Memory>) =>
    setDraft((current) => ({ ...current, ...next }));
  const move = (index: number, delta: number) =>
    setAttachments((items) => {
      const result = [...items];
      [result[index], result[index + delta]] = [
        result[index + delta],
        result[index],
      ];
      return result;
    });
  async function choose(files: FileList | null) {
    if (!files?.length) return;
    if (files.length + attachments.length > 3) {
      setError("사진은 세 장까지 담을 수 있어요.");
      return;
    }
    setError("");
    setProgress("사진을 준비하고 있어요…");
    try {
      for (const file of Array.from(files)) {
        const blob = await compressPhoto(file);
        if (!alive.current) return;
        const preview = URL.createObjectURL(blob);
        urls.current.add(preview);
        setAttachments((items) => [
          ...items,
          { id: crypto.randomUUID(), blob, preview },
        ]);
      }
    } catch (e) {
      setError(userMessage(e));
    } finally {
      if (alive.current) setProgress("");
    }
  }
  return (
    <Modal
      title={entry ? "기록 수정" : "이날의 기록 남기기"}
      close={() => {
        if (!progress) close();
      }}
    >
      <form
        className="editor memory-editor"
        onSubmit={async (e) => {
          e.preventDefault();
          if (progress) return;
          if (
            !draft.title.trim() &&
            !draft.content.trim() &&
            !attachments.length
          ) {
            setError("글이나 사진을 남겨주세요.");
            return;
          }
          setError("");
          setProgress("기록 저장 중…");
          try {
            const record = {
              ...draft,
              photoIds: attachments.map((item) => item.id),
            };
            if (store.demo) writeLocal(record);
            else {
              for (const [index, item] of attachments.entries())
                if (item.blob) {
                  setProgress(
                    `사진 저장 중 · ${index + 1}/${attachments.length}`,
                  );
                  await memoryRequest(
                    store,
                    photoPath(record.id + "/" + item.id),
                    { method: "POST", body: item.blob },
                  );
                }
              await memoryRequest(store, recordPath(record.id), {
                method: "POST",
                body: JSON.stringify(record),
              });
            }
            onSaved?.(record.id, record.localDate);
            close();
          } catch (e) {
            setError(userMessage(e));
          } finally {
            if (alive.current) setProgress("");
          }
        }}
      >
        <label>
          날짜
          <input
            type="date"
            max={today(store.me.timezone)}
            required
            value={draft.localDate}
            onChange={(e) => patch({ localDate: e.target.value })}
          />
        </label>
        <label>
          제목
          <input
            maxLength={120}
            value={draft.title}
            onChange={(e) => patch({ title: e.target.value })}
          />
        </label>
        <label>
          이야기
          <textarea
            rows={5}
            maxLength={5000}
            placeholder="기억하고 싶은 일이 있었나요?"
            value={draft.content}
            onChange={(e) => patch({ content: e.target.value })}
          />
        </label>
        <label>
          기분
          <select
            value={draft.mood}
            onChange={(e) => patch({ mood: e.target.value })}
          >
            <option value="">선택 안 함</option>
            {moods.map((mood) => (
              <option key={mood}>{mood}</option>
            ))}
          </select>
        </label>
        <label>
          연결할 일정
          <select
            value={draft.eventId}
            onChange={(e) => {
              const match = events.find((item) => item.id === e.target.value);
              patch({
                eventId: e.target.value,
                eventTitle: match?.title ?? "",
                eventDate: match?.localStartDate ?? "",
              });
            }}
          >
            <option value="">연결 안 함</option>
            {draft.eventId &&
              !events.some((item) => item.id === draft.eventId) && (
                <option value={draft.eventId}>{draft.eventTitle}</option>
              )}
            {events.map((item) => (
              <option key={item.id} value={item.id}>
                {item.title}
              </option>
            ))}
          </select>
        </label>
        {!store.demo && (
          <fieldset className="memory-attachments" disabled={!!progress}>
            <legend>사진 {attachments.length}/3</legend>
            {attachments.map((item, index) => (
              <div key={item.id} className="attachment-row">
                {item.preview ? (
                  <img src={item.preview} alt={`사진 ${index + 1} 미리보기`} />
                ) : (
                  <Photo id={item.id} />
                )}
                <div className="actions">
                  <button
                    type="button"
                    aria-label="사진 앞쪽으로"
                    disabled={!index}
                    onClick={() => move(index, -1)}
                  >
                    <ChevronLeft size={16} />
                  </button>
                  <button
                    type="button"
                    aria-label="사진 뒤쪽으로"
                    disabled={index === attachments.length - 1}
                    onClick={() => move(index, 1)}
                  >
                    <ChevronRight size={16} />
                  </button>
                  <button
                    type="button"
                    aria-label={`사진 ${index + 1} 빼기`}
                    onClick={() => {
                      if (item.preview) {
                        URL.revokeObjectURL(item.preview);
                        urls.current.delete(item.preview);
                      }
                      setAttachments((items) =>
                        items.filter((photo) => photo.id !== item.id),
                      );
                    }}
                  >
                    <X size={16} />
                  </button>
                </div>
              </div>
            ))}
            {attachments.length < 3 && (
              <label className="photo-picker">
                <ImagePlus size={17} /> 사진 추가
                <input
                  type="file"
                  multiple
                  accept="image/jpeg,image/png,image/webp,image/heic,image/heif,image/avif,.heic,.heif"
                  onChange={(e) => {
                    void choose(e.target.files);
                    e.target.value = "";
                  }}
                />
              </label>
            )}
          </fieldset>
        )}
        {progress && <p role="status">{progress}</p>}
        {error && (
          <p role="alert" className="error">
            {error}
          </p>
        )}
        <button className="primary" disabled={!!progress}>
          {error ? "기록 다시 저장" : "기록 저장"}
        </button>
      </form>
    </Modal>
  );
}
export const RecordMark = ({ linked }: { linked: boolean }) =>
  linked ? (
    <Heart
      className="linked-mark"
      size={12}
      fill="currentColor"
      aria-hidden="true"
    />
  ) : (
    <BookOpen
      className="journal-mark"
      size={12}
      strokeWidth={2.6}
      aria-hidden="true"
    />
  );
export async function deleteMemory(
  store: ReturnType<typeof useStore>,
  id: string,
) {
  await memoryRequest(store, recordPath(id), { method: "DELETE" });
}
