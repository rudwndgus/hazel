export type NotificationState =
  "unsupported" | "install" | "blocked" | "off" | "on";
type Request = (path: string, body: Record<string, unknown>) => Promise<any>;
export function notificationSupport(): NotificationState {
  const ios =
    /iPad|iPhone|iPod/.test(navigator.userAgent) ||
    (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  const installed =
    matchMedia("(display-mode: standalone)").matches ||
    !!(navigator as Navigator & { standalone?: boolean }).standalone;
  if (ios && !installed) return "install";
  if (
    !("Notification" in window) ||
    !("serviceWorker" in navigator) ||
    !("PushManager" in window)
  )
    return "unsupported";
  return Notification.permission === "denied" ? "blocked" : "off";
}
async function subscription() {
  const registration = await navigator.serviceWorker.getRegistration(
    import.meta.env.BASE_URL,
  );
  return registration?.pushManager.getSubscription() || null;
}
export async function notificationState(
  request: Request,
): Promise<NotificationState> {
  const support = notificationSupport();
  if (support !== "off") return support;
  if (Notification.permission !== "granted") return "off";
  const sub = await subscription();
  return sub &&
    (await request("/v1/push/status", { endpoint: sub.endpoint })).enabled
    ? "on"
    : "off";
}
export async function enableNotifications(request: Request) {
  const support = notificationSupport();
  if (support === "install")
    throw Error("홈 화면에 추가한 헤이즐에서 알림을 켜주세요.");
  if (support === "unsupported")
    throw Error("이 브라우저에서는 알림을 받을 수 없어요.");
  const api = import.meta.env.VITE_API_URL;
  if (!api)
    throw Error("지금은 알림을 연결할 수 없어요. 잠시 후 다시 시도해주세요.");
  const permission = await Notification.requestPermission();
  if (permission !== "granted")
    throw Error(
      "알림이 허용되지 않았어요. 기기 설정에서 헤이즐 알림을 켜주세요.",
    );
  const config = await fetch(api.replace(/\/$/, "") + "/v1/push/config", {
    signal: AbortSignal.timeout(10000),
  }).then((r) => r.json());
  const key = config.data?.publicKey;
  if (!key)
    throw Error("지금은 알림을 연결할 수 없어요. 잠시 후 다시 시도해주세요.");
  let registration = await navigator.serviceWorker.getRegistration(
    import.meta.env.BASE_URL,
  );
  if (!registration)
    registration = await navigator.serviceWorker.register(
      `${import.meta.env.BASE_URL}sw.js`,
    );
  await registration.update();
  const incoming = registration.installing || registration.waiting;
  if (incoming && incoming.state !== "activated") {
    await new Promise<void>((resolve, reject) => {
      const timeout = setTimeout(() => {
        incoming.removeEventListener("statechange", changed);
        reject(
          Error("알림 준비가 늦어지고 있어요. 새로고침한 뒤 다시 켜주세요."),
        );
      }, 15000);
      function changed() {
        if (incoming!.state === "activated") {
          clearTimeout(timeout);
          incoming!.removeEventListener("statechange", changed);
          resolve();
        } else if (incoming!.state === "redundant") {
          clearTimeout(timeout);
          incoming!.removeEventListener("statechange", changed);
          reject(Error("앱을 새로고침한 뒤 알림을 다시 켜주세요."));
        }
      }
      incoming.addEventListener("statechange", changed);
      changed();
    });
  }
  await navigator.serviceWorker.ready;
  const bytes = Uint8Array.from(
    atob(key.replace(/-/g, "+").replace(/_/g, "/")),
    (c) => c.charCodeAt(0),
  );
  let sub = await registration.pushManager.getSubscription();
  let fresh = false;
  if (!sub) {
    sub = await registration.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: bytes,
    });
    fresh = true;
  }
  try {
    await request("/v1/push/subscribe", { subscription: sub.toJSON() });
  } catch (error) {
    if (fresh) await sub.unsubscribe();
    throw error;
  }
}
export async function disableNotifications(request: Request) {
  if (!("serviceWorker" in navigator)) return;
  const sub = await subscription();
  if (!sub) return;
  try {
    await request("/v1/push/unsubscribe", { endpoint: sub.endpoint });
  } finally {
    await sub.unsubscribe();
  }
}
export async function testNotification(request: Request) {
  const sub = await subscription();
  if (!sub) throw Error("먼저 알림 받기를 켜주세요.");
  await request("/v1/push/test", { endpoint: sub.endpoint });
}
