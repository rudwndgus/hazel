import {
  FirestoreGateway,
  failure,
  list,
  str,
  strings,
  text,
  type Env,
  type Fields,
} from "./firebase";
import { Spaces } from "./spaces";
import { imageFormat, stripColorProfile } from "./image-format";
import { cleanCanvasJpeg } from "../../src/lib/cleanCanvasJpeg";
export const maxPhotosBytes = 400_000_000;
export const photoBytes = 200_000;
const reconcileDelay = 3_600_000;
const uuid = /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/;
export function requiredId(value: unknown): string {
  if (typeof value !== "string" || !uuid.test(value))
    throw failure(400, "기록을 다시 확인해주세요.");
  return value;
}
export function field(value: unknown, max: number) {
  if (typeof value !== "string" || value.length > max)
    throw failure(400, "입력한 내용을 확인해주세요.");
  return value;
}
export function dateField(value: unknown) {
  const date = field(value, 10);
  const time = new Date(date);
  if (
    !/^\d{4}-\d{2}-\d{2}$/.test(date) ||
    !Number.isFinite(+time) ||
    time.toISOString().slice(0, 10) !== date
  )
    throw failure(400, "날짜를 다시 확인해주세요.");
  return date;
}
type Photo = {
  id: string;
  couple_id: string;
  memory_id: string;
  uploader_id: string;
  mime_type: string;
};
function photos(env: Env) {
  if (!env.PHOTOS)
    throw failure(
      503,
      "지금은 사진을 불러올 수 없어요. 잠시 후 다시 시도해주세요.",
    );
  return env.PHOTOS;
}
export async function readBounded(request: Request, limit: number) {
  const reader = request.body?.getReader();
  if (!reader) return new Uint8Array();
  const chunks: Uint8Array[] = [];
  let length = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    length += value.byteLength;
    if (length > limit) {
      void reader.cancel();
      throw failure(413, "보내려는 사진이나 글의 크기를 줄여주세요.");
    }
    chunks.push(value);
  }
  const out = new Uint8Array(length);
  let offset = 0;
  for (const chunk of chunks) {
    out.set(chunk, offset);
    offset += chunk.length;
  }
  return out;
}

export async function memoryApi(
  request: Request,
  env: Env,
  uid: string,
  db: FirestoreGateway,
  notify?: import("./push").PartnerUpdate,
) {
  const { coupleId, members } = await new Spaces(db).membership(uid);
  const root = `couples/${coupleId}`;
  const path = new URL(request.url).pathname;
  const parts = path.split("/").slice(3);
  if (request.method === "GET" && parts[0] === "storage-usage") {
    const usage = await photos(env)
      .prepare("SELECT bytes,count FROM photo_usage WHERE couple_id=?")
      .bind(coupleId)
      .first<{ bytes: number; count: number }>();
    const total = await photos(env)
      .prepare("SELECT bytes FROM photo_usage WHERE couple_id='*'")
      .all<{ bytes: number }>();
    return {
      bytes: usage?.bytes || 0,
      count: usage?.count || 0,
      remaining: Math.max(
        0,
        Math.min(
          maxPhotosBytes - (total.results[0]?.bytes ?? 0),
          465_000_000 - total.meta.size_after,
        ),
      ),
      limit: maxPhotosBytes,
    };
  }
  if (parts[0] === "photos") {
    const id = requiredId(parts.at(-1));
    const d1 = photos(env);
    const row = await d1
      .prepare(
        "SELECT id,couple_id,memory_id,uploader_id,mime_type FROM memory_photos WHERE id=? AND couple_id=?",
      )
      .bind(id, coupleId)
      .first<Photo>();
    if (request.method === "POST" && parts.length === 3) {
      const memoryId = requiredId(parts[1]);
      const memory = await db.get(`${root}/memories/${memoryId}`);
      if (
        (memory && text(memory, "authorId") !== uid) ||
        (row && (row.uploader_id !== uid || row.memory_id !== memoryId))
      )
        throw failure(403, "내 기록에만 사진을 추가할 수 있어요.");
      if (row) return { id };
      const bytes = stripColorProfile(
        cleanCanvasJpeg(await readBounded(request, photoBytes)),
      );
      const { mime, width, height } = imageFormat(bytes);
      const actual = await d1.prepare("SELECT 1").run();
      if (actual.meta.size_after + bytes.length > 465_000_000)
        throw failure(413, "사진을 담을 공간이 다 찼어요.");
      try {
        // One SQL write checks both the per-record staging allowance and the global trigger cap.
        const result = await d1
          .prepare(
            `INSERT INTO memory_photos
          (id,couple_id,memory_id,uploader_id,mime_type,size_bytes,width,height,image_blob,created_at,reconcile_at)
          SELECT ?,?,?,?,?,?,?,?,?,?,? WHERE
          (SELECT count(*) FROM memory_photos WHERE couple_id=? AND memory_id=?) < 6`,
          )
          .bind(
            id,
            coupleId,
            memoryId,
            uid,
            mime,
            bytes.length,
            width,
            height,
            bytes.buffer,
            Date.now(),
            Date.now() + reconcileDelay,
            coupleId,
            memoryId,
          )
          .run();
        if (!result.meta.changes)
          throw failure(
            409,
            "이 기록에 추가할 수 있는 사진 공간이 부족해요. 잠시 후 다시 시도해주세요.",
          );
      } catch (e) {
        if (e instanceof Error && e.message.includes("photo_capacity"))
          throw failure(413, "사진을 담을 공간이 다 찼어요.");
        throw e;
      }
      return { id };
    }
    if (!row) throw failure(404, "사진을 찾을 수 없어요.");
    const record = await db.get(`${root}/memories/${row.memory_id}`);
    if (
      request.method === "DELETE" &&
      parts.length === 2 &&
      row.uploader_id === uid &&
      !strings(record, "photoIds").includes(id)
    ) {
      await d1.prepare("DELETE FROM memory_photos WHERE id=?").bind(id).run();
      return {};
    }
    if (
      request.method !== "GET" ||
      parts.length !== 2 ||
      !strings(record, "photoIds").includes(id)
    )
      throw failure(404, "사진을 찾을 수 없어요.");
    const blob = await d1
      .prepare("SELECT image_blob FROM memory_photos WHERE id=?")
      .bind(id)
      .first<number[]>("image_blob");
    if (!blob) throw failure(404, "사진을 찾을 수 없어요.");
    return new Response(new Uint8Array(blob), {
      headers: {
        "Content-Type": row.mime_type,
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  }
  const id = requiredId(parts[0]);
  if (parts.length !== 1 || !["POST", "DELETE"].includes(request.method))
    throw failure(404, "기록을 찾을 수 없어요.");
  const target = `${root}/memories/${id}`;
  const previous = await db.get(target);
  if (previous && text(previous, "authorId") !== uid)
    throw failure(403, "내 기록만 수정할 수 있어요.");
  const before = strings(previous, "photoIds");
  let keep: string[] = [];
  let fields: Fields | undefined;
  if (request.method === "POST") {
    const input = JSON.parse(
      new TextDecoder().decode(await readBounded(request, 32000)),
    );
    const title = field(input.title, 120).trim(),
      content = field(input.content, 5000).trim();
    const localDate = dateField(input.localDate);
    const mood = field(input.mood, 16);
    if (
      ![
        "",
        "좋았어요",
        "편안했어요",
        "설렜어요",
        "힘들었어요",
        "그저 그랬어요",
      ].includes(mood) ||
      !Array.isArray(input.photoIds) ||
      input.photoIds.length > 3
    )
      throw failure(400, "기록 내용을 확인해주세요.");
    keep = Array.from(new Set(input.photoIds.map(requiredId)));
    if (!title && !content && !keep.length)
      throw failure(400, "글이나 사진을 남겨주세요.");
    for (const photo of keep) {
      const match = await photos(env)
        .prepare(
          "SELECT id FROM memory_photos WHERE id=? AND couple_id=? AND memory_id=? AND uploader_id=?",
        )
        .bind(photo, coupleId, id, uid)
        .first();
      if (!match) throw failure(409, "사진을 다시 추가해주세요.");
    }
    const eventId = input.eventId ? requiredId(input.eventId) : "";
    const event = eventId && (await db.get(`${root}/events/${eventId}`));
    const preserved = eventId && text(previous, "eventId") === eventId;
    if (eventId && !event && !preserved)
      throw failure(409, "연결할 일정을 찾을 수 없어요.");
    const profile = await db.get(`${root}/members/${uid}`);
    fields = {
      id: str(id),
      coupleId: str(coupleId),
      authorId: str(uid),
      title: str(title),
      content: str(content),
      localDate: str(localDate),
      authorTimezone: str(text(profile, "timezone") || "UTC"),
      mood: str(mood),
      photoIds: list(keep),
      eventId: str(eventId),
      eventTitle: str(
        preserved
          ? text(previous, "eventTitle") || ""
          : event
            ? text(event, "title") || ""
            : "",
      ),
      eventDate: str(
        preserved
          ? text(previous, "eventDate") || ""
          : event
            ? text(event, "localStartDate") || ""
            : "",
      ),
      createdAt: previous?.fields.createdAt || str(new Date().toISOString()),
      updatedAt: str(new Date().toISOString()),
    };
  }
  // Schedule removed rows before changing Firestore. A failed write leaves the old
  // references intact and the reconciler will keep them.
  for (const photo of before.filter((id) => !keep.includes(id)))
    await photos(env)
      .prepare(
        "UPDATE memory_photos SET reconcile_at=? WHERE id=? AND uploader_id=? AND couple_id=?",
      )
      .bind(Date.now(), photo, uid, coupleId)
      .run();
  if (fields) await db.commit([db.write(target, fields)]);
  else if (previous) await db.commit([{ delete: db.name(target) }]);
  if (fields && keep.some((photo) => !before.includes(photo)))
    notify?.(coupleId, members, "photo", fields.localDate.stringValue!, id);
  return { id };
}

export async function reconcilePhoto(
  env: Env,
  db: FirestoreGateway,
  id: string,
  uid: string,
) {
  const d1 = photos(env);
  const row = await d1
    .prepare(
      "SELECT id,couple_id,memory_id,uploader_id FROM memory_photos WHERE id=? AND reconcile_at<=?",
    )
    .bind(id, Date.now())
    .first<Photo>();
  if (!row || row.uploader_id !== uid) return;
  const record = await db.get(
    `couples/${row.couple_id}/memories/${row.memory_id}`,
  );
  const query = strings(record, "photoIds").includes(id)
    ? "UPDATE memory_photos SET reconcile_at=NULL WHERE id=?"
    : "DELETE FROM memory_photos WHERE id=?";
  await d1.prepare(query).bind(id).run();
}
