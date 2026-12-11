import { createRemoteJWKSet, importPKCS8, jwtVerify, SignJWT } from "jose";
interface Env {
  FIREBASE_PROJECT_ID: string;
  FIREBASE_CLIENT_EMAIL?: string;
  FIREBASE_PRIVATE_KEY?: string;
  COUPLE_ID: string;
  ALLOWED_UIDS?: string;
  ALLOWED_ORIGIN: string;
  GATE: DurableObjectNamespace;
}
type Fields = Record<
  string,
  {
    stringValue?: string;
    booleanValue?: boolean;
    timestampValue?: string;
    integerValue?: string;
    arrayValue?: { values?: { stringValue: string }[] };
    nullValue?: null;
  }
>;
const jwks = createRemoteJWKSet(
  new URL(
    "https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com",
  ),
);
const statuses = [
  "idle",
  "eating",
  "working",
  "sleeping",
  "relaxing",
  "playing",
  "studying",
  "away",
  "commuting",
  "missing",
];
const json = (data: unknown, status = 200) => Response.json(data, { status });
const fail = (status: number, message: string) =>
  Object.assign(new Error(message), { status });
let access: { value: string; until: number; project: string } | undefined;
async function accessToken(env: Env) {
  if (!env.FIREBASE_PRIVATE_KEY || !env.FIREBASE_CLIENT_EMAIL)
    throw fail(503, "단축어 전용 연결은 아직 설정되지 않았어요.");
  if (
    access &&
    access.until > Date.now() &&
    access.project === env.FIREBASE_PROJECT_ID
  )
    return access.value;
  const key = await importPKCS8(
    env.FIREBASE_PRIVATE_KEY.replace(/\\n/g, "\n"),
    "RS256",
  );
  const assertion = await new SignJWT({
    scope: "https://www.googleapis.com/auth/datastore",
  })
    .setProtectedHeader({ alg: "RS256" })
    .setIssuer(env.FIREBASE_CLIENT_EMAIL)
    .setAudience("https://oauth2.googleapis.com/token")
    .setIssuedAt()
    .setExpirationTime("1h")
    .sign(key);
  const response = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    body: new URLSearchParams({
      grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
      assertion,
    }),
  });
  if (!response.ok)
    throw fail(503, "지금 연결이 원활하지 않아요. 잠시 후 다시 시도해주세요.");
  const data = (await response.json()) as { access_token: string };
  access = {
    value: data.access_token,
    until: Date.now() + 3300000,
    project: env.FIREBASE_PROJECT_ID,
  };
  return data.access_token;
}
async function firestore(
  env: Env,
  path: string,
  options: RequestInit = {},
  idToken?: string,
) {
  const response = await fetch(
    `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(env.FIREBASE_PROJECT_ID)}/databases/(default)/documents${path === ":commit" ? ":commit" : `/${path}`}`,
    {
      ...options,
      headers: {
        Authorization: `Bearer ${idToken ?? (await accessToken(env))}`,
        "Content-Type": "application/json",
      },
    },
  );
  if (response.status === 404) return null;
  if (response.status === 401) throw fail(401, "다시 로그인해주세요.");
  if (response.status === 403)
    throw fail(403, "이 공간에 접근할 수 없어요. 연결한 계정을 확인해주세요.");
  if (!response.ok)
    throw fail(503, "저장하지 못했어요. 잠시 후 다시 시도해주세요.");
  if (response.status === 204) return {};
  return (await response.json()) as { fields?: Fields };
}
const hash = async (value: string) =>
  Array.from(
    new Uint8Array(
      await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value)),
    ),
  )
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
async function identity(request: Request, env: Env) {
  const token = request.headers
    .get("Authorization")
    ?.match(/^Bearer (\S+)$/)?.[1];
  if (!token) throw fail(401, "먼저 로그인해주세요.");
  if (token.startsWith("hz_")) {
    const record = await firestore(
      env,
      `shortcutCredentials/${await hash(token)}`,
    );
    const f = record?.fields;
    if (
      !f ||
      f.revoked?.booleanValue ||
      !(Date.parse(f.expiresAt?.timestampValue || "") > Date.now())
    )
      throw fail(401, "단축어 연결이 만료됐어요. 다시 연결해주세요.");
    const uid = f.uid?.stringValue;
    if (!uid) throw fail(401, "단축어 연결을 다시 확인해주세요.");
    return { uid, shortcut: true };
  }
  try {
    const { payload } = await jwtVerify(token, jwks, {
      issuer: `https://securetoken.google.com/${env.FIREBASE_PROJECT_ID}`,
      audience: env.FIREBASE_PROJECT_ID,
      algorithms: ["RS256"],
    });
    if (!payload.sub) throw Error();
    return { uid: payload.sub, shortcut: false };
  } catch {
    throw fail(401, "로그인을 다시 해주세요.");
  }
}
async function membership(uid: string, env: Env, idToken?: string) {
  const allowed = env.ALLOWED_UIDS
    ? (JSON.parse(env.ALLOWED_UIDS) as string[])
    : null;
  if (allowed && (allowed.length !== 2 || !allowed.includes(uid)))
    throw fail(403, "아직 연결된 공간이 없어요.");
  const couple = await firestore(
    env,
    `couples/${encodeURIComponent(env.COUPLE_ID)}`,
    {},
    idToken,
  );
  const members =
    couple?.fields?.memberIds?.arrayValue?.values?.map((v) => v.stringValue) ||
    [];
  if (
    members.length < 1 ||
    members.length > 2 ||
    !members.includes(uid) ||
    (allowed && members.some((id) => !allowed.includes(id)))
  )
    throw fail(403, "상대방과의 연결을 확인해주세요.");
}
export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const origin = request.headers.get("Origin");
    const cors = {
      "Access-Control-Allow-Origin": env.ALLOWED_ORIGIN,
      "Access-Control-Allow-Methods": "GET, POST, DELETE, OPTIONS",
      "Access-Control-Allow-Headers":
        "Authorization, Content-Type, Idempotency-Key",
      Vary: "Origin",
      "Cache-Control": "no-store",
    };
    if (origin && origin !== env.ALLOWED_ORIGIN)
      return json(
        { success: false, error: "이 페이지에서는 연결할 수 없어요." },
        403,
      );
    if (request.method === "OPTIONS")
      return new Response(null, { status: 204, headers: cors });
    try {
      const url = new URL(request.url);
      if (url.pathname === "/health")
        return new Response(
          JSON.stringify({
            success: true,
            app: "HAZEL",
            push: "not-configured",
          }),
          { headers: { ...cors, "Content-Type": "application/json" } },
        );
      if (!["GET", "POST", "DELETE"].includes(request.method))
        throw fail(405, "요청 내용을 다시 확인해주세요.");
      const user = await identity(request, env);
      const idToken = user.shortcut
        ? undefined
        : request.headers.get("Authorization")!.slice(7);
      await membership(user.uid, env, idToken);
      if (user.shortcut && url.pathname.includes("/credentials"))
        throw fail(403, "단축어 연결은 로그인한 뒤 변경해주세요.");
      const body = await request.text();
      if (body.length > 4096)
        throw fail(413, "보내려는 내용을 조금 줄여주세요.");
      const internal = new Request(`https://gate.internal${url.pathname}`, {
        method: request.method,
        headers: {
          "X-Hazel-Uid": user.uid,
          ...(idToken ? { Authorization: `Bearer ${idToken}` } : {}),
          "Idempotency-Key": request.headers.get("Idempotency-Key") || "",
          "Content-Type": "application/json",
        },
        ...(request.method === "GET" ? {} : { body }),
      });
      const gate = env.GATE.get(env.GATE.idFromName(user.uid));
      const response = await gate.fetch(internal);
      return new Response(response.body, {
        status: response.status,
        headers: { ...cors, "Content-Type": "application/json" },
      });
    } catch (error) {
      const e = error as Error & { status?: number };
      return new Response(
        JSON.stringify({
          success: false,
          error: e.status
            ? e.message
            : "잠시 문제가 생겼어요. 다시 시도해주세요.",
        }),
        {
          status: e.status || 500,
          headers: { ...cors, "Content-Type": "application/json" },
        },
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
    // Serialize rate checks and side effects per UID; bounded request log prevents unbounded storage.
    return this.state.blockConcurrencyWhile(async () => {
      try {
        const uid = request.headers.get("X-Hazel-Uid")!;
        const idToken = request.headers.get("Authorization")?.slice(7);
        if (!uid) throw fail(401, "먼저 로그인해주세요.");
        const path = new URL(request.url).pathname;
        const minute = Math.floor(Date.now() / 60000);
        const rate = await this.state.storage.get<{
          minute: number;
          count: number;
        }>("rate");
        if (rate?.minute === minute && rate.count >= 20)
          throw fail(429, "잠시 후 다시 시도해주세요.");
        await this.state.storage.put("rate", {
          minute,
          count: rate?.minute === minute ? rate.count + 1 : 1,
        });
        const raw = request.method === "GET" ? "" : await request.text();
        let body: Record<string, unknown> = {};
        try {
          body = raw ? JSON.parse(raw) : {};
        } catch {
          throw fail(400, "보내는 내용을 다시 확인해주세요.");
        }
        if (!body || typeof body !== "object" || Array.isArray(body))
          throw fail(400, "보내는 내용을 다시 확인해주세요.");
        const needsKey =
          request.method === "POST" && !path.includes("/credentials");
        const key = request.headers.get("Idempotency-Key") || "";
        if (needsKey && !/^[A-Za-z0-9_-]{16,100}$/.test(key))
          throw fail(400, "요청을 다시 보내주세요.");
        const signature = await hash(path + raw);
        const history =
          (await this.state.storage.get<
            Record<string, { signature: string; data: unknown; at: number }>
          >("history")) || {};
        if (needsKey && history[key]) {
          if (history[key].signature !== signature)
            throw fail(409, "내용이 바뀌었어요. 새로 요청해주세요.");
          return json(history[key].data);
        }
        const document = `couples/${encodeURIComponent(this.env.COUPLE_ID)}/members/${encodeURIComponent(uid)}`;
        const timestamp = new Date().toISOString();
        let result: unknown;
        if (path === "/v1/shortcuts/credentials" && request.method === "POST") {
          const old = await this.state.storage.get<string>("credential");
          if (old)
            await firestore(this.env, `shortcutCredentials/${old}`, {
              method: "DELETE",
            });
          const random = Array.from(crypto.getRandomValues(new Uint8Array(32)))
            .map((v) => v.toString(16).padStart(2, "0"))
            .join("");
          const token = `hz_${random}`;
          const id = await hash(token);
          const expiresAt = new Date(Date.now() + 90 * 86400000).toISOString();
          await firestore(this.env, `shortcutCredentials/${id}`, {
            method: "PATCH",
            body: JSON.stringify({
              fields: {
                uid: { stringValue: uid },
                createdAt: { timestampValue: timestamp },
                expiresAt: { timestampValue: expiresAt },
                revoked: { booleanValue: false },
              },
            }),
          });
          await this.state.storage.put("credential", id);
          result = {
            success: true,
            data: {
              token,
              expiresAt,
              scopes: [
                "activity:write",
                "availability:read",
                "availability:write",
              ],
            },
          };
        } else if (
          path === "/v1/shortcuts/credentials" &&
          request.method === "DELETE"
        ) {
          const old = await this.state.storage.get<string>("credential");
          if (old)
            await firestore(this.env, `shortcutCredentials/${old}`, {
              method: "DELETE",
            });
          await this.state.storage.delete("credential");
          result = { success: true };
        } else if (path === "/v1/availability" && request.method === "GET") {
          const f = (await firestore(this.env, document, {}, idToken))?.fields;
          const until = f?.availableUntil?.stringValue || null;
          result = {
            success: true,
            data: {
              available:
                !!f?.callAvailable?.booleanValue &&
                (!until || Date.parse(until) > Date.now()),
              availableUntil: until,
            },
          };
        } else {
          let fields: Fields = {
            serverUpdatedAt: { timestampValue: timestamp },
          };
          if (path === "/v1/activity" && request.method === "POST") {
            if (
              typeof body.status !== "string" ||
              !statuses.includes(body.status) ||
              Object.keys(body).some((k) => k !== "status")
            )
              throw fail(400, "활동을 다시 선택해주세요.");
            fields = {
              ...fields,
              activity: { stringValue: body.status },
              statusUpdatedAt: { timestampValue: timestamp },
            };
          } else if (
            path === "/v1/availability/on" &&
            request.method === "POST"
          ) {
            const duration = body.durationMinutes ?? 60;
            const message =
              body.message ?? "지금 통화할 수 있어. 편하게 연락해";
            if (
              ![0, 30, 60, 120].includes(duration as number) ||
              typeof message !== "string" ||
              message.length > 140 ||
              Object.keys(body).some(
                (k) => !["durationMinutes", "message"].includes(k),
              )
            )
              throw fail(400, "통화 시간과 메시지를 확인해주세요.");
            fields = {
              ...fields,
              callAvailable: { booleanValue: true },
              availableUntil:
                duration === 0
                  ? { nullValue: null }
                  : {
                      stringValue: new Date(
                        Date.now() + Number(duration) * 60000,
                      ).toISOString(),
                    },
              message: { stringValue: message },
            };
          } else if (
            path === "/v1/availability/off" &&
            request.method === "POST"
          ) {
            if (Object.keys(body).length)
              throw fail(400, "요청 내용을 다시 확인해주세요.");
            fields = {
              ...fields,
              callAvailable: { booleanValue: false },
              availableUntil: { nullValue: null },
            };
          } else throw fail(404, "요청한 페이지를 찾지 못했어요.");
          const transforms = Object.keys(fields).filter(
            (name) => name === "serverUpdatedAt" || name === "statusUpdatedAt",
          );
          transforms.forEach((name) => delete fields[name]);
          await firestore(
            this.env,
            ":commit",
            {
              method: "POST",
              body: JSON.stringify({
                writes: [
                  {
                    update: {
                      name: `projects/${this.env.FIREBASE_PROJECT_ID}/databases/(default)/documents/${document}`,
                      fields,
                    },
                    updateMask: { fieldPaths: Object.keys(fields) },
                    updateTransforms: transforms.map((fieldPath) => ({
                      fieldPath,
                      setToServerValue: "REQUEST_TIME",
                    })),
                    currentDocument: { exists: true },
                  },
                ],
              }),
            },
            idToken,
          );
          result = {
            success: true,
            data: { updatedAt: timestamp },
            notification: { status: "not-configured" },
          };
        }
        if (needsKey) {
          const bounded = Object.fromEntries(
            Object.entries(history)
              .filter(([, v]) => Date.now() - v.at < 86400000)
              .slice(-99),
          );
          bounded[key] = { signature, data: result, at: Date.now() };
          await this.state.storage.put("history", bounded);
        }
        return json(result);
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
