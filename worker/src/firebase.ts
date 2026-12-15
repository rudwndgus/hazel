import { importPKCS8, SignJWT } from "jose";
import type {
  D1Database,
  DurableObjectNamespace,
} from "@cloudflare/workers-types";
export interface Env {
  FIREBASE_PROJECT_ID: string;
  FIREBASE_CLIENT_EMAIL?: string;
  FIREBASE_PRIVATE_KEY?: string;
  VAPID_PUBLIC_KEY?: string;
  VAPID_PRIVATE_KEY?: string;
  ALLOWED_ORIGIN: string;
  GATE: DurableObjectNamespace;
  PHOTOS?: D1Database;
}
export type Value = {
  stringValue?: string;
  booleanValue?: boolean;
  timestampValue?: string;
  integerValue?: string;
  doubleValue?: number;
  arrayValue?: { values?: Value[] };
  nullValue?: null;
};
export type Fields = Record<string, Value>;
export type Document = { name: string; fields: Fields; updateTime: string };
export type Write = {
  update?: { name: string; fields: Fields };
  updateMask?: { fieldPaths: string[] };
  updateTransforms?: { fieldPath: string; setToServerValue: "REQUEST_TIME" }[];
  currentDocument?: { exists: boolean } | { updateTime: string };
  delete?: string;
};
export const failure = (status: number, message: string) =>
  Object.assign(new Error(message), { status });
export const str = (value: string): Value => ({ stringValue: value });
export const list = (values: string[]): Value => ({
  arrayValue: { values: values.map(str) },
});
export const timestamp = (value: number): Value => ({
  timestampValue: new Date(value).toISOString(),
});
export const nil: Value = { nullValue: null };
export const text = (document: Document | undefined, key: string) =>
  document?.fields[key]?.stringValue;
export const strings = (document: Document | undefined, key: string) =>
  document?.fields[key]?.arrayValue?.values
    ?.map((v) => v.stringValue)
    .filter((v): v is string => typeof v === "string") || [];
export const digest = async (value: string) =>
  Array.from(
    new Uint8Array(
      await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value)),
    ),
  )
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
let cached: { project: string; value: string; until: number } | undefined;
async function accessToken(env: Env) {
  if (!env.FIREBASE_CLIENT_EMAIL || !env.FIREBASE_PRIVATE_KEY)
    throw failure(503, "지금은 연결할 수 없어요. 잠시 후 다시 시도해주세요.");
  if (cached?.project === env.FIREBASE_PROJECT_ID && cached.until > Date.now())
    return cached.value;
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
    throw failure(503, "지금은 연결할 수 없어요. 잠시 후 다시 시도해주세요.");
  const result = (await response.json()) as { access_token: string };
  cached = {
    project: env.FIREBASE_PROJECT_ID,
    value: result.access_token,
    until: Date.now() + 3300000,
  };
  return cached.value;
}
/** Test transports may point at the isolated Emulator; production always uses Google and a server identity. */
export class FirestoreGateway {
  readonly base: string;
  constructor(
    readonly env: Env,
    private token: () => Promise<string> = () => accessToken(env),
    base?: string,
  ) {
    this.base =
      base ||
      `https://firestore.googleapis.com/v1/projects/${env.FIREBASE_PROJECT_ID}/databases/(default)/documents`;
  }
  name(path: string) {
    return `projects/${this.env.FIREBASE_PROJECT_ID}/databases/(default)/documents/${path}`;
  }
  async request(suffix: string, method = "GET", body?: unknown) {
    const response = await fetch(this.base + suffix, {
      method,
      signal: AbortSignal.timeout(10000),
      headers: {
        Authorization: `Bearer ${await this.token()}`,
        "Content-Type": "application/json",
      },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
    if (response.status === 404) return undefined;
    if (!response.ok) {
      const error = Object.assign(
        failure(503, "저장하지 못했어요. 잠시 후 다시 시도해주세요."),
        { conflict: response.status === 409 },
      );
      throw error;
    }
    return response.status === 204 ? {} : await response.json();
  }
  async get(path: string, transaction?: string): Promise<Document | undefined> {
    if (transaction) {
      const result = (await this.request(":batchGet", "POST", {
        documents: [this.name(path)],
        transaction,
      })) as { found?: Document; missing?: string }[];
      return result.find((item) => item.found)?.found;
    }
    return (await this.request("/" + path)) as Document | undefined;
  }
  write(
    path: string,
    fields: Fields,
    options: { create?: boolean; mask?: string[]; serverTimes?: string[] } = {},
  ): Write {
    return {
      update: { name: this.name(path), fields },
      ...(options.create ? { currentDocument: { exists: false } } : {}),
      ...(options.mask ? { updateMask: { fieldPaths: options.mask } } : {}),
      ...(options.serverTimes?.length
        ? {
            updateTransforms: options.serverTimes.map((fieldPath) => ({
              fieldPath,
              setToServerValue: "REQUEST_TIME" as const,
            })),
          }
        : {}),
    };
  }
  async commit(writes: Write[], transaction?: string) {
    await this.request(":commit", "POST", {
      writes,
      ...(transaction ? { transaction } : {}),
    });
  }
  async transact<T>(
    action: (transaction: string) => Promise<{ writes: Write[]; result: T }>,
  ): Promise<T> {
    for (let attempt = 0; attempt < 5; attempt++) {
      const begun = (await this.request(":beginTransaction", "POST", {})) as {
        transaction: string;
      };
      try {
        const { writes, result } = await action(begun.transaction);
        await this.commit(writes, begun.transaction);
        return result;
      } catch (error) {
        try {
          await this.request(":rollback", "POST", {
            transaction: begun.transaction,
          });
        } catch {}
        if (!(error as { conflict?: boolean }).conflict || attempt === 4)
          throw error;
      }
    }
    throw failure(409, "연결이 바뀌었어요. 다시 시도해주세요.");
  }
}
