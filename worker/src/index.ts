import { createRemoteJWKSet, jwtVerify } from "jose";
import {
  FirestoreGateway,
  failure,
  digest,
  str,
  nil,
  text,
  type Env,
  type Fields,
} from "./firebase";
import { Spaces } from "./spaces";
import { PushService, type PushEvent } from "./push";
import { memoryApi, readBounded, reconcilePhoto } from "./memories";
import { calendarApi, dueReminders, remind } from "./calendar";
const jwks = createRemoteJWKSet(
  new URL(
    "https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com",
  ),
);
const activities = [
  "idle",
  "eating",
  "working",
  "sleeping",
  "relaxing",
  "playing",
  "exercising",
  "studying",
  "away",
  "commuting",
  "missing",
];
const json = (data: unknown, status = 200) => Response.json(data, { status });
async function identity(request: Request, env: Env, db: FirestoreGateway) {
  const token = request.headers
    .get("Authorization")
    ?.match(/^Bearer (\S+)$/)?.[1];
  if (!token) throw failure(401, "먼저 로그인해주세요.");
  if (token.startsWith("hz_")) {
    const record = await db.get(`shortcutCredentials/${await digest(token)}`);
    const uid = text(record, "uid");
    if (
      !uid ||
      record?.fields.revoked?.booleanValue ||
      !(Date.parse(record?.fields.expiresAt?.timestampValue || "") > Date.now())
    )
      throw failure(401, "단축어 연결이 만료됐어요. 다시 연결해주세요.");
    const mapping = await db.get(`userSpaces/${uid}`);
    if (
      !text(record, "coupleId") ||
      text(record, "coupleId") !== text(mapping, "coupleId")
    )
      throw failure(401, "단축어를 다시 연결해주세요.");
    return { uid, shortcut: true };
  }
  try {
    const { payload } = await jwtVerify(token, jwks, {
      issuer: `https://securetoken.google.com/${env.FIREBASE_PROJECT_ID}`,
      audience: env.FIREBASE_PROJECT_ID,
      algorithms: ["RS256"],
    });
    if (!payload.sub) throw Error();
    if (payload.email_verified !== true)
      throw failure(403, "이메일 인증을 먼저 완료해주세요.");
    return { uid: payload.sub, shortcut: false };
  } catch (error) {
    if ((error as { status?: number }).status === 403) throw error;
    throw failure(401, "다시 로그인해주세요.");
  }
}
export default {
  async scheduled(_: ScheduledController, env: Env) {
    const db = new FirestoreGateway(env);
    const dispatch = async (uid: string, action: string, id: string) => {
      const response = await env.GATE.get(env.GATE.idFromName(uid)).fetch(
        "https://gate.internal/internal/" + action + "/" + id,
        { method: "POST", headers: { "X-Hazel-Uid": uid } },
      );
      if (!response.ok)
        console.warn("scheduled work failed", action, response.status);
      await response.body?.cancel();
    };
    const pending = await Promise.allSettled([
      dueReminders(db).then((rows) =>
        Promise.all(
          rows.map((row) =>
            dispatch(
              text(row, "recipient")!,
              "reminder",
              row.name.split("/").at(-1)!,
            ),
          ),
        ),
      ),
      env.PHOTOS?.prepare(
        "SELECT id,uploader_id FROM memory_photos WHERE reconcile_at<=? ORDER BY reconcile_at LIMIT 4",
      )
        .bind(Date.now())
        .all<{ id: string; uploader_id: string }>()
        .then((rows) =>
          Promise.all(
            rows.results.map((row) =>
              dispatch(row.uploader_id, "photo", row.id),
            ),
          ),
        ),
    ]);
    for (const item of pending)
      if (item.status === "rejected") console.warn("scheduled query failed");
  },
  async fetch(request: Request, env: Env): Promise<Response> {
    const cors = {
      "Access-Control-Allow-Origin": env.ALLOWED_ORIGIN,
      "Access-Control-Allow-Methods": "GET, POST, DELETE, OPTIONS",
      "Access-Control-Allow-Headers":
        "Authorization, Content-Type, Idempotency-Key",
      Vary: "Origin",
      "Cache-Control": "no-store",
    };
    const respond = (data: unknown, status = 200) =>
      new Response(JSON.stringify(data), {
        status,
        headers: { ...cors, "Content-Type": "application/json" },
      });
    const origin = request.headers.get("Origin");
    if (origin && origin !== env.ALLOWED_ORIGIN)
      return respond(
        { success: false, error: "이 페이지에서는 연결할 수 없어요." },
        403,
      );
    if (request.method === "OPTIONS")
      return new Response(null, { status: 204, headers: cors });
    try {
      const path = new URL(request.url).pathname;
      if (path === "/health")
        return respond({
          success: true,
          app: "HAZEL",
          storageReady:
            !!env.FIREBASE_CLIENT_EMAIL && !!env.FIREBASE_PRIVATE_KEY,
          features: {
            spaces: true,
            invitations: true,
            push: !!env.VAPID_PRIVATE_KEY && !!env.VAPID_PUBLIC_KEY,
            memories: !!env.PHOTOS,
          },
        });
      if (path === "/v1/push/config" && request.method === "GET")
        return respond({
          success: true,
          data: { publicKey: env.VAPID_PUBLIC_KEY || null },
        });
      if (!path.startsWith("/v1/"))
        throw failure(404, "요청한 페이지를 찾지 못했어요.");
      if (!["GET", "POST", "DELETE"].includes(request.method))
        throw failure(405, "요청 내용을 다시 확인해주세요.");
      const user = await identity(request, env, new FirestoreGateway(env));
      const memory = path.startsWith("/v1/memories/");
      const calendar = path.startsWith("/v1/calendar/");
      if (
        user.shortcut &&
        (path.startsWith("/v1/spaces") ||
          path.startsWith("/v1/invites") ||
          path.startsWith("/v1/push") ||
          path.includes("/credentials") ||
          memory ||
          calendar)
      )
        throw failure(403, "앱에서 로그인한 뒤 이용해주세요.");
      const body =
        request.method === "GET"
          ? undefined
          : await readBounded(
              request,
              memory && path.startsWith("/v1/memories/photos/")
                ? 200000
                : memory || calendar
                  ? 32000
                  : 4096,
            );
      const response = await env.GATE.get(env.GATE.idFromName(user.uid)).fetch(
        new Request(`https://gate.internal${path}`, {
          method: request.method,
          headers: {
            "X-Hazel-Uid": user.uid,
            "X-Hazel-Shortcut": String(user.shortcut),
            "Idempotency-Key":
              request.headers.get("Idempotency-Key") ||
              (user.shortcut ? crypto.randomUUID() : ""),
            "Content-Type": "application/json",
          },
          ...(request.method === "GET" ? {} : { body }),
        }),
      );
      return new Response(response.body, {
        status: response.status,
        headers: { ...Object.fromEntries(response.headers), ...cors },
      });
    } catch (error) {
      const e = error as Error & { status?: number };
      return respond(
        {
          success: false,
          error: e.status
            ? e.message
            : "잠시 문제가 생겼어요. 다시 시도해주세요.",
        },
        e.status || 500,
      );
    }
  },
};
export class UserGate {
  constructor(
    private state: DurableObjectState,
    private env: Env,
  ) {}
  async fetch(request: Request): Promise<Response> {
    return this.state.blockConcurrencyWhile(async () => {
      try {
        const uid = request.headers.get("X-Hazel-Uid");
        if (!uid) throw failure(401, "먼저 로그인해주세요.");
        const path = new URL(request.url).pathname,
          minute = Math.floor(Date.now() / 60000);
        if (
          path.startsWith("/internal/reminder/") ||
          path.startsWith("/internal/photo/")
        ) {
          const db = new FirestoreGateway(this.env),
            id = path.split("/").at(-1)!;
          if (path.startsWith("/internal/photo/"))
            await reconcilePhoto(this.env, db, id, uid);
          else
            await remind(
              db,
              new PushService(db, this.state, this.env, uid),
              uid,
              id,
              (await this.state.storage.get<boolean>("calendarAlerts")) !==
                false,
            );
          return json({ success: true });
        }
        if (path === "/internal/push" && request.method === "POST") {
          const event = (await request.json()) as PushEvent;
          return json({
            success: true,
            data: await new PushService(
              new FirestoreGateway(this.env),
              this.state,
              this.env,
              uid,
            ).deliver(event),
          });
        }
        const media =
          path.startsWith("/v1/memories/") && request.method === "GET";
        const rateKey = media ? "mediaRate" : "rate";
        const rate = await this.state.storage.get<{
          minute: number;
          count: number;
        }>(rateKey);
        if (rate?.minute === minute && rate.count >= (media ? 100 : 20))
          throw failure(429, "잠시 후 다시 시도해주세요.");
        await this.state.storage.put(rateKey, {
          minute,
          count: rate?.minute === minute ? rate.count + 1 : 1,
        });
        const dispatch = (recipient: string, event: PushEvent) => {
          this.state.waitUntil(
            this.env.GATE.get(this.env.GATE.idFromName(recipient))
              .fetch(
                new Request("https://gate.internal/internal/push", {
                  method: "POST",
                  headers: {
                    "X-Hazel-Uid": recipient,
                    "Content-Type": "application/json",
                  },
                  body: JSON.stringify(event),
                }),
              )
              .then(async (response) => {
                if (!response.ok)
                  console.warn("push dispatch failed", response.status);
                await response.body?.cancel();
              })
              .catch(() => console.warn("push dispatch interrupted")),
          );
        };
        const notify: import("./push").PartnerUpdate = (
          coupleId,
          members,
          kind,
          date,
          id,
        ) => {
          const recipient = members.find((member) => member !== uid);
          if (recipient && members.length === 2)
            dispatch(recipient, {
              id: crypto.randomUUID(),
              senderUid: uid,
              coupleId,
              kind,
              url: `./#/calendar?date=${date}&${kind}=${id}`,
            });
        };
        if (path.startsWith("/v1/memories/")) {
          const result = await memoryApi(
            request,
            this.env,
            uid,
            new FirestoreGateway(this.env),
            notify,
          );
          return result instanceof Response
            ? result
            : json({ success: true, data: result });
        }
        if (path.startsWith("/v1/calendar/")) {
          if (path === "/v1/calendar/alerts") {
            if (request.method === "POST") {
              const body = await request.json<{ enabled?: boolean }>();
              if (typeof body.enabled !== "boolean")
                throw failure(400, "알림 설정을 확인해주세요.");
              await this.state.storage.put("calendarAlerts", body.enabled);
            } else if (request.method !== "GET")
              throw failure(405, "요청을 확인해주세요.");
            return json({
              success: true,
              data: {
                enabled:
                  (await this.state.storage.get<boolean>("calendarAlerts")) !==
                  false,
              },
            });
          }
          const body =
            request.method === "POST"
              ? await request.json<Record<string, unknown>>()
              : {};
          const data = await calendarApi(
            new FirestoreGateway(this.env),
            uid,
            request.method,
            path.slice("/v1/calendar/".length),
            body,
            notify,
          );
          return json({ success: true, data });
        }
        let body: Record<string, unknown> = {};
        const raw = request.method === "GET" ? "" : await request.text();
        try {
          body = raw ? JSON.parse(raw) : {};
        } catch {
          throw failure(400, "보내는 내용을 다시 확인해주세요.");
        }
        if (!body || typeof body !== "object" || Array.isArray(body))
          throw failure(400, "보내는 내용을 다시 확인해주세요.");
        const needsKey =
            request.method === "POST" && !path.endsWith("/credentials"),
          key = request.headers.get("Idempotency-Key") || "";
        if (needsKey && !/^[A-Za-z0-9_-]{16,100}$/.test(key))
          throw failure(400, "요청을 다시 보내주세요.");
        const signature = await digest(path + raw),
          history =
            (await this.state.storage.get<
              Record<string, { signature: string; data: unknown; at: number }>
            >("history")) || {};
        if (needsKey && history[key]) {
          if (history[key].signature !== signature)
            throw failure(409, "내용이 바뀌었어요. 새로 요청해주세요.");
          return json(history[key].data);
        }
        const db = new FirestoreGateway(this.env),
          spaces = new Spaces(db);
        const push = new PushService(db, this.state, this.env, uid);
        let data: Record<string, unknown>;
        if (request.method === "POST" && path.startsWith("/v1/push/")) {
          if (path === "/v1/push/subscribe")
            data = await push.register(body.subscription);
          else if (path === "/v1/push/unsubscribe")
            data = await push.remove(body.endpoint);
          else if (path === "/v1/push/status")
            data = await push.status(body.endpoint);
          else if (path === "/v1/push/test") {
            const { coupleId } = await spaces.membership(uid);
            if (
              typeof body.endpoint !== "string" ||
              body.endpoint.length > 2048
            )
              throw failure(400, "알림 연결을 다시 확인해주세요.");
            data = await push.deliver(
              { id: key, coupleId, senderUid: uid, kind: "test" },
              body.endpoint,
            );
            if (!data.accepted)
              throw failure(
                503,
                "알림을 보내지 못했어요. 알림 허용과 기기 연결을 다시 확인해주세요.",
              );
          } else throw failure(404, "요청한 페이지를 찾지 못했어요.");
        } else if (request.method === "POST" && path === "/v1/spaces") {
          if (Object.keys(body).some((k) => !["name", "city"].includes(k)))
            throw failure(400, "이름과 도시를 확인해주세요.");
          data = await spaces.create(uid, body);
        } else if (
          request.method === "POST" &&
          path === "/v1/spaces/disconnect"
        ) {
          if (Object.keys(body).some((k) => k !== "coupleId"))
            throw failure(400, "요청 내용을 다시 확인해주세요.");
          data = await spaces.disconnect(uid, body.coupleId);
        } else if (request.method === "POST" && path === "/v1/invites") {
          if (Object.keys(body).length)
            throw failure(400, "요청 내용을 다시 확인해주세요.");
          data = await spaces.invite(uid);
        } else if (request.method === "POST" && path === "/v1/invites/accept") {
          if (
            Object.keys(body).some((k) => !["name", "city", "code"].includes(k))
          )
            throw failure(400, "입력한 내용을 확인해주세요.");
          data = await spaces.accept(uid, body);
        } else {
          const { coupleId, members } = await spaces.membership(uid);
          const memberPath = `couples/${coupleId}/members/${uid}`;
          if (
            path === "/v1/shortcuts/credentials" &&
            request.method === "POST"
          ) {
            const old = await this.state.storage.get<string>("credential");
            const token =
                "hz_" +
                Array.from(crypto.getRandomValues(new Uint8Array(32)), (v) =>
                  v.toString(16).padStart(2, "0"),
                ).join(""),
              hash = await digest(token),
              expiresAt = new Date(Date.now() + 90 * 86400000).toISOString();
            await db.commit([
              ...(old
                ? [{ delete: db.name(`shortcutCredentials/${old}`) }]
                : []),
              db.write(
                `shortcutCredentials/${hash}`,
                {
                  uid: str(uid),
                  coupleId: str(coupleId),
                  expiresAt: { timestampValue: expiresAt },
                  revoked: { booleanValue: false },
                },
                { create: true, serverTimes: ["createdAt"] },
              ),
            ]);
            await this.state.storage.put("credential", hash);
            return json({ success: true, data: { token, expiresAt } });
          } else if (
            path === "/v1/shortcuts/credentials" &&
            request.method === "DELETE"
          ) {
            const old = await this.state.storage.get<string>("credential");
            if (old)
              await db.commit([
                { delete: db.name(`shortcutCredentials/${old}`) },
              ]);
            await this.state.storage.delete("credential");
            return json({ success: true });
          } else if (path === "/v1/availability" && request.method === "GET") {
            const profile = await db.get(memberPath),
              until = text(profile, "availableUntil") || null;
            return json({
              success: true,
              data: {
                available:
                  !!profile?.fields.callAvailable?.booleanValue &&
                  (!until || Date.parse(until) > Date.now()),
                availableUntil: until,
              },
            });
          } else {
            let fields: Fields = {},
              times = ["serverUpdatedAt"];
            if (path === "/v1/activity" && request.method === "POST") {
              if (
                typeof body.status !== "string" ||
                !activities.includes(body.status) ||
                Object.keys(body).some((k) => k !== "status")
              )
                throw failure(400, "활동을 다시 선택해주세요.");
              fields = { activity: str(body.status) };
              times.push("statusUpdatedAt");
            } else if (
              path === "/v1/availability/on" &&
              request.method === "POST"
            ) {
              const duration = body.durationMinutes ?? 60,
                message = body.message ?? "";
              if (
                ![0, 30, 60, 120].includes(duration as number) ||
                typeof message !== "string" ||
                message.length > 140 ||
                Object.keys(body).some(
                  (k) => !["durationMinutes", "message"].includes(k),
                )
              )
                throw failure(400, "통화 시간과 메시지를 확인해주세요.");
              fields = {
                callAvailable: { booleanValue: true },
                availableUntil:
                  duration === 0
                    ? nil
                    : str(
                        new Date(
                          Date.now() + Number(duration) * 60000,
                        ).toISOString(),
                      ),
                message: str(message),
              };
            } else if (
              path === "/v1/availability/off" &&
              request.method === "POST"
            ) {
              if (Object.keys(body).length)
                throw failure(400, "요청 내용을 다시 확인해주세요.");
              fields = {
                callAvailable: { booleanValue: false },
                availableUntil: nil,
              };
            } else throw failure(404, "요청한 페이지를 찾지 못했어요.");
            const write = db.write(memberPath, fields, {
              mask: Object.keys(fields),
              serverTimes: times,
            });
            write.currentDocument = { exists: true };
            const previous = await db.get(memberPath);
            await db.commit([write]);
            const wasAvailable =
              !!previous?.fields.callAvailable?.booleanValue &&
              (!text(previous, "availableUntil") ||
                Date.parse(text(previous, "availableUntil")!) > Date.now());
            const changed =
              path === "/v1/activity"
                ? text(previous, "activity") !== body.status
                : wasAvailable !== !!fields.callAvailable?.booleanValue;
            const recipient = members.find((member) => member !== uid);
            if (changed && recipient) {
              const event: PushEvent = {
                id: await digest(uid + key + path),
                coupleId,
                senderUid: uid,
                kind: path === "/v1/activity" ? "activity" : "call",
              };
              dispatch(recipient, event);
            }
            data = { updatedAt: new Date().toISOString() };
          }
        }
        const response = { success: true, data };
        if (needsKey) {
          const bounded = Object.fromEntries(
            Object.entries(history)
              .filter(([, v]) => Date.now() - v.at < 86400000)
              .slice(-99),
          );
          const safeData = { ...data };
          if ("invite" in safeData) safeData.invite = null;
          bounded[key] = {
            signature,
            data: { success: true, data: safeData },
            at: Date.now(),
          };
          await this.state.storage.put("history", bounded);
        }
        return json(response);
      } catch (error) {
        const e = error as Error & { status?: number };
        return json(
          {
            success: false,
            error: e.status
              ? e.message
              : "잠시 문제가 생겼어요. 다시 시도해주세요.",
          },
          e.status || 500,
        );
      }
    });
  }
}
