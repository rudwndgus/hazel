import {
  failure,
  list,
  str,
  strings,
  text,
  type Document,
  type Env,
  type Fields,
  type FirestoreGateway,
} from "./firebase";
import { dateField, field, requiredId } from "./memories";
import { Spaces } from "./spaces";
import { PushService } from "./push";
export const offsets = ["1440", "180", "60", "30", "10", "0"];
const statuses = ["pending", "completed", "cancelled"];
const iso = (time: number) => new Date(time).toISOString();
function moment(value: unknown) {
  const string = field(value, 40);
  if (!Number.isFinite(Date.parse(string)))
    throw failure(400, "시간을 확인해주세요.");
  return iso(Date.parse(string));
}
function preferences(value: unknown): string[] {
  if (
    !Array.isArray(value) ||
    value.length > 6 ||
    value.some((item) => !offsets.includes(item))
  )
    throw failure(400, "알림 시간을 확인해주세요.");
  return [...new Set(value)];
}
export async function calendarApi(
  db: FirestoreGateway,
  uid: string,
  method: string,
  rawId: string,
  body: Record<string, unknown>,
  notify?: import("./push").PartnerUpdate,
) {
  const id = requiredId(rawId);
  const { coupleId, members } = await new Spaces(db).membership(uid);
  const root = `couples/${coupleId}`,
    path = `${root}/events/${id}`;
  const saved = await db.transact(async (transaction) => {
    const space = await db.get(root, transaction);
    if (!strings(space, "memberIds").includes(uid))
      throw failure(403, "연결을 확인해주세요.");
    const current = await db.get(path, transaction);
    const eventType = text(current, "eventType") ?? body.eventType;
    const ownerId = text(current, "ownerId") ?? uid;
    if (current && eventType !== "shared" && ownerId !== uid)
      throw failure(403, "내 일정만 바꿀 수 있어요.");
    if (!["POST", "DELETE"].includes(method))
      throw failure(405, "요청을 확인해주세요.");
    const previousJobs = strings(current, "reminderJobs").map((job) => ({
      delete: db.name(`calendarReminders/${job}`),
    }));
    if (method === "DELETE")
      return {
        writes: current ? [...previousJobs, { delete: db.name(path) }] : [],
        result: { id, added: "" },
      };
    if (eventType !== "shared" && eventType !== "personal")
      throw failure(400, "일정 종류를 골라주세요.");
    const title = field(body.title, 120).trim(),
      notes = field(body.notes, 4000);
    const startDate = dateField(body.localStartDate),
      endDate = dateField(body.localEndDate);
    const zone = field(body.inputTimezone, 80),
      allDay = body.allDay;
    const status =
      body.completionStatus ?? text(current, "completionStatus") ?? "pending";
    if (
      !title ||
      endDate < startDate ||
      typeof allDay !== "boolean" ||
      typeof status !== "string" ||
      !statuses.includes(status)
    )
      throw failure(400, "일정 내용을 확인해주세요.");
    try {
      new Intl.DateTimeFormat("ko", { timeZone: zone });
    } catch {
      throw failure(400, "기준 시간대를 확인해주세요.");
    }
    const starts = allDay ? "" : moment(body.startsAtUtc),
      ends = allDay ? "" : moment(body.endsAtUtc);
    if (!allDay && starts >= ends)
      throw failure(400, "종료 시간을 시작 시간 뒤로 정해주세요.");
    const choices = preferences(body.reminderPreferences ?? []);
    const base = allDay
      ? choices.length
        ? moment(body.reminderBaseUtc)
        : ""
      : starts;
    if (
      allDay &&
      base &&
      new Intl.DateTimeFormat("sv-SE", {
        timeZone: zone,
        dateStyle: "short",
      }).format(new Date(base)) !== startDate
    )
      throw failure(
        400,
        "종일 일정의 시작 날짜에 맞춰 알림 시각을 골라주세요.",
      );
    const baseClock = allDay ? field(body.reminderClock ?? "09:00", 5) : "";
    const recipients = (eventType === "shared" ? members : [uid]).filter(
      (member) => strings(space, "memberIds").includes(member),
    );
    const revision = crypto.randomUUID();
    const jobs =
      status === "pending"
        ? choices.flatMap((offset) => {
            const due = Date.parse(base) - Number(offset) * 60_000;
            if (!(due > Date.now())) return [];
            return recipients.map((recipient, i) => {
              const id = `${revision}-${offset}-${i}`;
              return {
                id,
                fields: {
                  coupleId: str(coupleId),
                  eventId: str(rawId),
                  recipient: str(recipient),
                  revision: str(revision),
                  due: str(iso(due)),
                  nextAt: str(iso(due)),
                  offset: str(offset),
                },
              };
            });
          })
        : [];
    const fields: Fields = {
      id: str(id),
      coupleId: str(coupleId),
      title: str(title),
      notes: str(notes),
      createdBy: str(text(current, "createdBy") ?? uid),
      ownerId: str(ownerId),
      updatedBy: str(uid),
      eventType: str(eventType),
      allDay: { booleanValue: allDay },
      inputTimezone: str(zone),
      localStartDate: str(startDate),
      localEndDate: str(endDate),
      startsAtUtc: str(starts),
      endsAtUtc: str(ends),
      completionStatus: str(status),
      reminderPreferences: list(choices),
      reminderClock: str(baseClock),
      reminderBaseUtc: str(base),
      reminderRevision: str(revision),
      reminderJobs: list(jobs.map((job) => job.id)),
    };
    if (status === "completed") {
      fields.completedAt = current?.fields.completedAt ?? str(iso(Date.now()));
      fields.completedBy = current?.fields.completedBy ?? str(uid);
    }
    return {
      result: { id, added: !current && status === "pending" ? startDate : "" },
      writes: [
        ...previousJobs,
        db.write(path, fields, { serverTimes: ["serverUpdatedAt"] }),
        ...jobs.map((job) =>
          db.write(`calendarReminders/${job.id}`, job.fields),
        ),
      ],
    };
  });
  if (saved.added) notify?.(coupleId, members, "event", saved.added, id);
  return { id };
}

export async function dueReminders(db: FirestoreGateway) {
  const results = (await db.request(":runQuery", "POST", {
    structuredQuery: {
      from: [{ collectionId: "calendarReminders" }],
      where: {
        fieldFilter: {
          field: { fieldPath: "nextAt" },
          op: "LESS_THAN_OR_EQUAL",
          value: str(iso(Date.now())),
        },
      },
      limit: 4,
    },
  })) as { document?: Document }[];
  return (results ?? []).flatMap((row) => (row.document ? [row.document] : []));
}

export async function remind(
  db: FirestoreGateway,
  push: PushService,
  uid: string,
  jobId: string,
  enabled: boolean,
) {
  const path = `calendarReminders/${jobId}`,
    job = await db.get(path);
  if (
    !job ||
    text(job, "recipient") !== uid ||
    Date.parse(text(job, "nextAt") || "") > Date.now()
  )
    return;
  const precondition = { updateTime: job.updateTime };
  const drop = () =>
    db.commit([{ delete: db.name(path), currentDocument: precondition }]);
  const coupleId = text(job, "coupleId")!,
    eventId = text(job, "eventId")!;
  const due = Date.parse(text(job, "due") || "");
  const event = await db.get(`couples/${coupleId}/events/${eventId}`);
  const mapping = await db.get(`userSpaces/${uid}`);
  if (
    !enabled ||
    !event ||
    Date.now() - due > 20 * 60_000 ||
    text(mapping, "coupleId") !== coupleId ||
    text(event, "completionStatus") !== "pending" ||
    text(job, "revision") !== text(event, "reminderRevision") ||
    (text(event, "eventType") !== "shared" && text(event, "ownerId") !== uid)
  ) {
    await drop();
    return;
  }
  const minutes = Number(text(job, "offset"));
  const when =
    minutes === 1440
      ? "내일 예정이에요."
      : minutes === 0
        ? "시작할 시간이에요."
        : minutes >= 60
          ? `${minutes / 60}시간 남았어요.`
          : `${minutes}분 남았어요.`;
  const anchor = text(event, "localStartDate")!;
  const result = await push.deliver({
    id: jobId,
    coupleId,
    senderUid: uid,
    kind: "reminder",
    body: `${text(event, "title")} · ${when}`,
    url: `./#/calendar?date=${anchor}&event=${eventId}`,
  });
  if (result.failed && !result.accepted) {
    const update = db.write(
      path,
      { nextAt: str(iso(Date.now() + 5 * 60_000)) },
      { mask: ["nextAt"] },
    );
    await db.commit([{ ...update, currentDocument: precondition }]);
  } else await drop();
}
