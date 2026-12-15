import { useEffect, useState } from "react";
import { DateTime } from "luxon";
import {
  collection,
  getDocs,
  limit,
  orderBy,
  query,
  startAfter,
  where,
  type QueryDocumentSnapshot,
} from "firebase/firestore";
import { db, useStore } from "../lib/store";
import { memoryRequest } from "../lib/memories";
import { zipFiles } from "../lib/backup";
import { userMessage } from "../lib/labels";
import type { Memory } from "../types";

type Usage = { bytes: number; count: number; remaining: number; limit: number };
function size(bytes: number) {
  return bytes < 1_000_000
    ? `${(bytes / 1000).toFixed(0)} KB`
    : `${(bytes / 1_000_000).toFixed(1)} MB`;
}
export function MemoryStorage({ manage }: { manage: () => void }) {
  const store = useStore();
  const selected = DateTime.now()
    .setZone(store.me.timezone)
    .toFormat("yyyy-MM");
  const [month, setMonth] = useState(selected),
    [usage, setUsage] = useState<Usage>();
  const [part, setPart] = useState("all"),
    [alerts, setAlerts] = useState<boolean>();
  const [error, setError] = useState(""),
    [progress, setProgress] = useState(""),
    [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    memoryRequest(store, "/v1/memories/storage-usage", {
      signal: AbortSignal.any([controller.signal, AbortSignal.timeout(15000)]),
    })
      .then((r) => r.json())
      .then((body) => {
        if (!controller.signal.aborted) setUsage(body.data);
      })
      .catch((e) => {
        if (!controller.signal.aborted) setError(userMessage(e));
      });
    memoryRequest(store, "/v1/calendar/alerts", {
      signal: AbortSignal.any([controller.signal, AbortSignal.timeout(15000)]),
    })
      .then((r) => r.json())
      .then((body) => {
        if (!controller.signal.aborted) setAlerts(body.data.enabled);
      })
      .catch(() => {});
    return () => controller.abort();
  }, [store.user?.uid, store.coupleId, attempt]);
  async function backup() {
    if (!db || !store.coupleId || !month) return;
    const root = `couples/${store.coupleId}`;
    const start = month + (part === "late" ? "-16" : "-01");
    const end =
      part === "early"
        ? month + "-15"
        : DateTime.fromISO(start).endOf("month").toISODate()!;
    const files: { name: string; data: Uint8Array }[] = [],
      records: Memory[] = [];
    let cursor: QueryDocumentSnapshot | undefined,
      bytes = 0;
    setError("");
    setProgress("기록을 모으고 있어요…");
    try {
      const events = await getDocs(
        query(
          collection(db, root + "/events"),
          where(
            "localEndDate",
            ">=",
            DateTime.fromISO(start).minus({ days: 2 }).toISODate(),
          ),
          where(
            "localStartDate",
            "<=",
            DateTime.fromISO(end).plus({ days: 2 }).toISODate(),
          ),
        ),
      );
      do {
        const batch = await getDocs(
          query(
            collection(db, root + "/memories"),
            where("localDate", ">=", start),
            where("localDate", "<=", end),
            orderBy("localDate"),
            ...(cursor ? [startAfter(cursor)] : []),
            limit(25),
          ),
        );
        cursor = batch.size === 25 ? batch.docs.at(-1) : undefined;
        for (const item of batch.docs) {
          const record = { ...item.data(), id: item.id } as Memory;
          records.push(record);
          for (const id of record.photoIds) {
            setProgress(`사진을 모으고 있어요 · ${files.length + 1}장`);
            const response = await memoryRequest(
              store,
              "/v1/memories/photos/" + id,
            );
            const data = new Uint8Array(await response.arrayBuffer());
            bytes += data.length;
            if (bytes > 16_000_000 || files.length >= 70)
              throw Error(
                "사진이 많아요. 보름 단위로 나누어 받거나 사진을 개별로 저장해주세요.",
              );
            files.push({
              name: `photos/${id}.${response.headers.get("Content-Type") === "image/webp" ? "webp" : "jpg"}`,
              data,
            });
          }
        }
      } while (cursor);
      files.unshift({
        name: "hazel.json",
        data: new TextEncoder().encode(
          JSON.stringify(
            {
              app: "HAZEL",
              month,
              memories: records,
              events: events.docs.map((event) => ({
                ...event.data(),
                id: event.id,
              })),
              people: store.data.people,
            },
            null,
            2,
          ),
        ),
      });
      const url = URL.createObjectURL(zipFiles(files)),
        anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = `hazel-${start}-to-${end}.zip`;
      anchor.click();
      setTimeout(() => URL.revokeObjectURL(url), 30000);
    } catch (e) {
      setError(userMessage(e));
    } finally {
      setProgress("");
    }
  }
  return (
    <section className="settings-section">
      {alerts !== undefined && (
        <label className="check-label">
          <input
            type="checkbox"
            checked={alerts}
            onChange={async (e) => {
              const enabled = e.target.checked;
              try {
                await memoryRequest(store, "/v1/calendar/alerts", {
                  method: "POST",
                  body: JSON.stringify({ enabled }),
                });
                setAlerts(enabled);
              } catch (error) {
                setError(userMessage(error));
              }
            }}
          />{" "}
          일정 알림 받기
        </label>
      )}
      <h3>우리의 기록 저장 공간</h3>
      {usage && (
        <>
          <progress
            aria-label="사진 저장 공간"
            max={usage.limit}
            value={usage.limit - usage.remaining}
          />
          <p>
            사진 {usage.count}장 · {size(usage.bytes)} 사용
          </p>
          <p className="muted">
            최대 {size(usage.limit)} · {size(usage.remaining)} 남음
          </p>
          {usage.remaining <= usage.limit * 0.3 && (
            <p>
              {usage.remaining <= usage.limit * 0.1
                ? "사진을 담을 공간이 거의 다 찼어요."
                : "사진 저장 공간의 70%를 사용했어요."}
            </p>
          )}
        </>
      )}
      {!usage && (
        <button
          className="full-button"
          onClick={() => {
            setError("");
            setAttempt((value) => value + 1);
          }}
        >
          저장 공간 다시 확인
        </button>
      )}
      <button className="full-button" onClick={manage}>
        사진이 있는 내 기록 정리
      </button>
      <div className="editor">
        <label>
          백업할 달
          <input
            type="month"
            value={month}
            onChange={(e) => setMonth(e.target.value)}
          />
        </label>
        <label>
          백업 기간
          <select value={part} onChange={(e) => setPart(e.target.value)}>
            <option value="all">한 달</option>
            <option value="early">1일~15일</option>
            <option value="late">16일~말일</option>
          </select>
        </label>
        <button
          className="full-button"
          disabled={!!progress || !month}
          onClick={backup}
        >
          선택한 달의 기록과 사진 내려받기
        </button>
      </div>
      {progress && <p role="status">{progress}</p>}
      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}
    </section>
  );
}
