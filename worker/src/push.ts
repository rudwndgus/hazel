import {
  buildPushPayload,
  type PushSubscription,
} from "@block65/webcrypto-web-push";
import {
  FirestoreGateway,
  digest,
  failure,
  str,
  text,
  type Env,
} from "./firebase";
import { Spaces } from "./spaces";

export type PushEvent = {
  id: string;
  coupleId: string;
  senderUid: string;
  kind: "activity" | "call" | "test" | "reminder" | "photo" | "event";
  body?: string;
  url?: string;
};
export type PartnerUpdate = (
  coupleId: string,
  members: string[],
  kind: "event" | "photo",
  date: string,
  id: string,
) => void;
interface PushState {
  storage: {
    get<T>(key: string): Promise<T | undefined>;
    put(key: string, value: unknown): Promise<void>;
  };
}
export const activityCopy: Record<string, string> = {
  idle: "집에 있어요",
  eating: "밥을 먹고 있어요",
  working: "일하고 있어요",
  sleeping: "잠들었어요",
  relaxing: "쉬고 있어요",
  playing: "놀고 있어요",
  exercising: "운동하고 있어요",
  studying: "공부하고 있어요",
  away: "외출했어요",
  commuting: "이동하고 있어요",
  missing: "내 생각을 하고 있어요",
};
export function subscriptionInput(value: unknown): PushSubscription {
  const s = value as Partial<PushSubscription> | null;
  if (!s || typeof s.endpoint !== "string" || s.endpoint.length > 2048)
    throw failure(400, "알림 연결을 다시 시도해주세요.");
  let url: URL;
  try {
    url = new URL(s.endpoint);
  } catch {
    throw failure(400, "알림 주소를 확인하지 못했어요.");
  }
  const host = url.hostname;
  const allowed =
    host === "fcm.googleapis.com" ||
    host === "updates.push.services.mozilla.com" ||
    host === "web.push.apple.com" ||
    host.endsWith(".push.apple.com") ||
    host.endsWith(".notify.windows.com");
  if (
    !allowed ||
    url.protocol !== "https:" ||
    url.username ||
    url.password ||
    (url.port && url.port !== "443") ||
    url.hash
  )
    throw failure(400, "이 기기의 알림 연결을 확인하지 못했어요.");
  const keys = s.keys;
  if (
    !keys ||
    !/^[A-Za-z0-9_-]{87}=?$/.test(keys.p256dh) ||
    !/^[A-Za-z0-9_-]{22}={0,2}$/.test(keys.auth)
  )
    throw failure(400, "알림 연결을 다시 시도해주세요.");
  return {
    endpoint: s.endpoint,
    expirationTime: s.expirationTime ?? null,
    keys: { p256dh: keys.p256dh, auth: keys.auth },
  };
}
export class PushService {
  constructor(
    private db: FirestoreGateway,
    private state: PushState,
    private env: Env,
    private uid: string,
    // Workers checks the receiver of native fetch, unlike Node's test runtime.
    private send: typeof fetch = fetch.bind(globalThis),
  ) {}
  async register(value: unknown) {
    if (!this.env.VAPID_PRIVATE_KEY || !this.env.VAPID_PUBLIC_KEY)
      throw failure(503, "지금은 알림을 연결할 수 없어요.");
    const subscription = subscriptionInput(value);
    const { coupleId } = await new Spaces(this.db).membership(this.uid);
    const hash = await digest(subscription.endpoint);
    let devices = (await this.state.storage.get<string[]>("pushDevices")) || [];
    devices = [...devices.filter((id) => id !== hash), hash];
    const removed = devices.slice(0, Math.max(0, devices.length - 5));
    devices = devices.slice(-5);
    await this.db.commit([
      this.db.write(
        `pushDevices/${hash}`,
        {
          uid: str(this.uid),
          coupleId: str(coupleId),
          endpoint: str(subscription.endpoint),
          p256dh: str(subscription.keys.p256dh),
          auth: str(subscription.keys.auth),
        },
        { serverTimes: ["updatedAt"] },
      ),
    ]);
    await this.state.storage.put("pushDevices", devices);
    for (const old of removed) {
      const record = await this.db.get(`pushDevices/${old}`);
      if (text(record, "uid") === this.uid)
        await this.db.commit([{ delete: this.db.name(`pushDevices/${old}`) }]);
    }
    return { enabled: true };
  }
  async status(endpoint: unknown) {
    if (typeof endpoint !== "string" || endpoint.length > 2048)
      return { enabled: false };
    const hash = await digest(endpoint);
    const record = await this.db.get(`pushDevices/${hash}`);
    const mapping = await this.db.get(`userSpaces/${this.uid}`);
    const enabled =
      !!mapping &&
      text(record, "uid") === this.uid &&
      text(record, "coupleId") === text(mapping, "coupleId");
    // Repair an interrupted registration after Firestore committed but the
    // per-user device index did not. Never attach an old or transferred device.
    if (enabled) {
      const ids = (await this.state.storage.get<string[]>("pushDevices")) || [];
      if (!ids.includes(hash))
        await this.state.storage.put("pushDevices", [...ids, hash].slice(-5));
    }
    return { enabled };
  }
  async remove(endpoint: unknown) {
    if (typeof endpoint !== "string" || endpoint.length > 2048)
      throw failure(400, "알림 연결을 다시 확인해주세요.");
    const hash = await digest(endpoint),
      record = await this.db.get(`pushDevices/${hash}`);
    if (text(record, "uid") === this.uid)
      await this.db.commit([{ delete: this.db.name(`pushDevices/${hash}`) }]);
    const devices =
      (await this.state.storage.get<string[]>("pushDevices")) || [];
    await this.state.storage.put(
      "pushDevices",
      devices.filter((id) => id !== hash),
    );
    return { enabled: false };
  }
  async deliver(event: PushEvent, onlyEndpoint?: unknown) {
    const { coupleId, members } = await new Spaces(this.db).membership(
      this.uid,
    );
    if (
      coupleId !== event.coupleId ||
      !members.includes(event.senderUid) ||
      (event.kind === "reminder" && event.senderUid !== this.uid) ||
      (event.kind !== "test" &&
        event.kind !== "reminder" &&
        (members.length !== 2 || event.senderUid === this.uid))
    )
      return { accepted: 0, failed: 0 };
    if (
      event.kind === "event" &&
      (await this.state.storage.get<boolean>("calendarAlerts")) === false
    )
      return { accepted: 0, failed: 0 };
    const seen =
      (await this.state.storage.get<Record<string, number>>("pushEvents")) ||
      {};
    if (seen[event.id]) return { accepted: 0, failed: 0 };
    const remember = () =>
      this.state.storage.put("pushEvents", {
        ...Object.fromEntries(
          Object.entries(seen)
            .filter(([, at]) => Date.now() - at < 86400000)
            .slice(-99),
        ),
        [event.id]: Date.now(),
      });
    if (event.kind !== "reminder") await remember();
    const sender =
      event.kind === "reminder"
        ? undefined
        : await this.db.get(`couples/${coupleId}/members/${event.senderUid}`);
    const name = text(sender, "name") || "상대방";
    const body =
      event.kind === "photo"
        ? `${name}님이 사진을 올렸어요.`
        : event.kind === "event"
          ? `${name}님이 일정을 추가했어요.`
          : event.kind === "reminder"
            ? event.body || "일정 시간이 다가왔어요."
            : event.kind === "test"
              ? "알림을 받을 준비가 됐어요."
              : event.kind === "activity"
                ? `${name}님이 ${activityCopy[text(sender, "activity") || "idle"] || "상태를 바꿨어요"}.`
                : sender?.fields.callAvailable?.booleanValue
                  ? `${name}님이 지금 통화할 수 있어요.`
                  : `${name}님은 지금 통화가 어려워요.`;
    const devices =
      (await this.state.storage.get<string[]>("pushDevices")) || [];
    let accepted = 0,
      failed = 0;
    const expired: string[] = [];
    const targetHash =
      typeof onlyEndpoint === "string" ? await digest(onlyEndpoint) : null;
    await Promise.all(
      (targetHash ? [targetHash] : devices).map(async (hash) => {
        const record = await this.db.get(`pushDevices/${hash}`);
        if (
          text(record, "uid") !== this.uid ||
          text(record, "coupleId") !== coupleId
        )
          return;
        try {
          const subscription = subscriptionInput({
            endpoint: text(record, "endpoint"),
            keys: {
              p256dh: text(record, "p256dh"),
              auth: text(record, "auth"),
            },
          });
          const payload = await buildPushPayload(
            {
              data: JSON.stringify({
                title: "HAZEL",
                body,
                tag: `hazel-${event.kind}`,
                url: event.url ?? "./#/",
              }),
              options: { ttl: 180, urgency: "high" },
            },
            subscription,
            {
              subject: "https://rudwndgus.github.io/hazel/",
              publicKey: this.env.VAPID_PUBLIC_KEY!,
              privateKey: this.env.VAPID_PRIVATE_KEY!,
            },
          );
          const response = await this.send(subscription.endpoint, {
            ...payload,
            // Never forward a subscription to a redirect target. Workers
            // rejects "error" on this compatibility date. 3xx fails below.
            redirect: "manual",
            signal: AbortSignal.timeout(8000),
          });
          if (response.status === 404 || response.status === 410)
            expired.push(subscription.endpoint);
          else if (response.ok) accepted++;
          else {
            console.warn("push rejected", response.status, event.kind);
            failed++;
          }
        } catch (error) {
          console.warn(
            "push failed",
            event.kind,
            error instanceof Error ? error.name : "unknown",
          );
          failed++;
        }
      }),
    );
    for (const endpoint of expired) await this.remove(endpoint);
    if (event.kind === "reminder" && accepted) await remember();
    return { accepted, failed };
  }
}
