import { useEffect, useState } from "react";
import {
  collection,
  limit,
  onSnapshot,
  orderBy,
  query,
  where,
} from "firebase/firestore";
import { DateTime } from "luxon";
import { db, useStore } from "./store";
import type { Memory } from "../types";
import { cleanCanvasJpeg } from "./cleanCanvasJpeg";
const key = "hazel-calendar-memories-v1";
function localRecords(): Memory[] {
  try {
    return JSON.parse(localStorage.getItem(key) || "[]");
  } catch {
    return [];
  }
}
export async function memoryRequest(
  store: ReturnType<typeof useStore>,
  path: string,
  init: RequestInit = {},
) {
  const token = await store.user?.getIdToken();
  const base = import.meta.env.VITE_API_URL;
  if (!token || !base) throw Error("로그인한 뒤 다시 시도해주세요.");
  let response: Response;
  try {
    response = await fetch(base.replace(/\/$/, "") + path, {
      ...init,
      cache: "no-store",
      signal: init.signal ?? AbortSignal.timeout(25000),
      headers: { ...init.headers, Authorization: "Bearer " + token },
    });
  } catch {
    throw Error("인터넷 연결을 확인한 뒤 다시 시도해주세요.");
  }
  if (!response.ok) {
    const body = await response.json().catch(() => null);
    throw Error(
      body?.error ||
        "기록을 불러오거나 저장하지 못했어요. 잠시 후 다시 시도해주세요.",
    );
  }
  return response;
}

export function useMemories(
  month: string,
  count: number,
  includeAdjacent: boolean,
  enabled: boolean,
) {
  const store = useStore(),
    { coupleId, demo, user } = store;
  const scope = `${demo ? "local" : coupleId}:${month}:${count}:${includeAdjacent}`;
  const [state, setState] = useState<{
    scope: string;
    records: Memory[];
    error?: string;
  }>({ scope: "", records: [] });
  const [version, refresh] = useState(0);
  const first = DateTime.fromISO(month + "-01");
  const startDay = includeAdjacent
    ? first.minus({ days: first.weekday % 7 })
    : first;
  const start = startDay.toISODate()!;
  const end = (
    includeAdjacent ? startDay.plus({ days: 41 }) : first.endOf("month")
  ).toISODate()!;
  useEffect(() => {
    if (!enabled) return;
    if (demo) {
      setState({
        scope,
        records: localRecords()
          .filter(
            (record) => record.localDate >= start && record.localDate <= end,
          )
          .sort((a, b) => b.localDate.localeCompare(a.localDate))
          .slice(0, includeAdjacent ? undefined : count + 1),
      });
      return;
    }
    if (!coupleId || !db || !user) return;
    return onSnapshot(
      query(
        collection(db, `couples/${coupleId}/memories`),
        where("localDate", ">=", start),
        where("localDate", "<=", end),
        orderBy("localDate", "desc"),
        ...(includeAdjacent ? [] : [limit(count + 1)]),
      ),
      (snapshot) =>
        setState({
          scope,
          records: snapshot.docs.map(
            (item) => ({ ...item.data(), id: item.id }) as Memory,
          ),
        }),
      () =>
        setState({
          scope,
          records: [],
          error: "기록을 불러오지 못했어요. 잠시 후 다시 시도해주세요.",
        }),
    );
  }, [scope, version, user?.uid, enabled]);
  const writeLocal = (record: Memory, remove = false) => {
    const records = localRecords().filter((item) => item.id !== record.id);
    if (!remove) records.push(record);
    localStorage.setItem(key, JSON.stringify(records));
    refresh((value) => value + 1);
  };
  return {
    records:
      enabled && state.scope === scope
        ? [...state.records].sort(
            (a, b) =>
              b.localDate.localeCompare(a.localDate) ||
              b.createdAt.localeCompare(a.createdAt),
          )
        : [],
    error: state.scope === scope ? state.error : undefined,
    writeLocal,
  };
}

export async function compressPhoto(file: File) {
  if (
    file.size > 40_000_000 ||
    !/\.(jpe?g|png|webp|heic|heif|avif)$/i.test(file.name) ||
    /^(video|audio)\/|gif/i.test(file.type)
  )
    throw Error("정지 사진을 선택해주세요. 40MB 이하의 사진을 열 수 있어요.");
  if (/\.(png|webp)$/i.test(file.name)) {
    const bytes = new Uint8Array(await file.arrayBuffer());
    const tag = /\.png$/i.test(file.name) ? "acTL" : "ANIM";
    const view = new DataView(bytes.buffer);
    const isPng = tag === "acTL";
    for (let i = isPng ? 8 : 12; i + 8 <= bytes.length;) {
      const label = String.fromCharCode(
        ...bytes.subarray(i + (isPng ? 4 : 0), i + (isPng ? 8 : 4)),
      );
      if (label === tag) throw Error("움직이는 이미지는 첨부할 수 없어요.");
      const size = view.getUint32(i + (isPng ? 0 : 4), !isPng);
      i += isPng ? size + 12 : size + 8 + (size % 2);
    }
  }
  const src = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = src;
    try {
      await image.decode();
    } catch {
      throw Error(
        "이 사진을 열 수 없어요. JPEG나 PNG 사진으로 다시 선택해주세요.",
      );
    }
    const canvas = document.createElement("canvas"),
      ctx = canvas.getContext("2d", { alpha: false });
    if (!ctx || !image.naturalWidth) throw Error("사진을 처리하지 못했어요.");
    for (const size of [1280, 1040, 840, 660, 480]) {
      const scale = Math.min(
        1,
        size / Math.max(image.naturalWidth, image.naturalHeight),
      );
      canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
      canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
      ctx.fillStyle = "white";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
      for (const quality of [0.84, 0.72, 0.6, 0.48]) {
        let blob = await new Promise<Blob | null>((resolve) =>
          canvas.toBlob(resolve, "image/webp", quality),
        );
        if (blob?.type !== "image/webp")
          blob = await new Promise<Blob | null>((resolve) =>
            canvas.toBlob(resolve, "image/jpeg", quality),
          );
        if (!blob?.size || blob.size > (quality === 0.84 ? 200_000 : 150_000))
          continue;
        if (blob.type === "image/webp") return blob;
        if (blob.type === "image/jpeg") {
          const clean = cleanCanvasJpeg(
            new Uint8Array(await blob.arrayBuffer()),
          );
          return new Blob([new Uint8Array(clean)], { type: "image/jpeg" });
        }
      }
    }
    throw Error("사진을 선명하게 줄이기 어려워요. 다른 사진을 선택해주세요.");
  } finally {
    URL.revokeObjectURL(src);
  }
}
