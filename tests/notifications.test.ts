import { afterEach, describe, it, expect, vi } from "vitest";
import {
  notificationSupport,
  enableNotifications,
  disableNotifications,
  notificationState,
} from "../src/lib/notifications";
afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});
function browser(permission = "default", ios = false) {
  vi.stubEnv("VITE_API_URL", "https://api.example.test");
  const order: string[] = [];
  const sub = {
    endpoint: "https://fcm.googleapis.com/fcm/send/browser-test",
    toJSON: () => ({ endpoint: "device" }),
    unsubscribe: vi.fn(async () => true),
  };
  let existing: any = null;
  const registration = {
    update: vi.fn(async () => {}),
    pushManager: {
      getSubscription: vi.fn(async () => existing),
      subscribe: vi.fn(async () => {
        existing = sub;
        return sub;
      }),
    },
  };
  const notification = {
    permission,
    requestPermission: vi.fn(async () => {
      order.push("permission");
      notification.permission = "granted";
      return "granted";
    }),
  };
  vi.stubGlobal("Notification", notification);
  vi.stubGlobal("window", { Notification: notification, PushManager: {} });
  vi.stubGlobal("navigator", {
    userAgent: ios ? "iPhone" : "Chrome",
    platform: "",
    maxTouchPoints: 0,
    serviceWorker: {
      getRegistration: async () => registration,
      ready: Promise.resolve(registration),
    },
  });
  vi.stubGlobal("matchMedia", () => ({ matches: false }));
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => {
      order.push("fetch");
      return {
        json: async () => ({
          data: { publicKey: Buffer.alloc(65, 1).toString("base64url") },
        }),
      };
    }),
  );
  return {
    order,
    sub,
    notification,
    registration,
    setExisting: () => {
      existing = sub;
    },
  };
}
describe("notification consent and device lifecycle", () => {
  it("explains iPhone installation without requesting permission", () => {
    const { notification } = browser("default", true);
    expect(notificationSupport()).toBe("install");
    expect(notification.requestPermission).not.toHaveBeenCalled();
  });
  it("starts permission from the tap before fetching and persists only after subscribing", async () => {
    const { order, registration } = browser();
    const request = vi.fn(async () => ({ enabled: true }));
    await enableNotifications(request);
    expect(order).toEqual(["permission", "fetch"]);
    expect(registration.pushManager.subscribe).toHaveBeenCalled();
    expect(request).toHaveBeenCalledWith("/v1/push/subscribe", {
      subscription: { endpoint: "device" },
    });
  });
  it("does not subscribe or send a request after permission refusal", async () => {
    const { notification, registration } = browser();
    notification.requestPermission.mockImplementation(async () => "denied");
    const request = vi.fn();
    await expect(enableNotifications(request)).rejects.toThrow("허용되지");
    expect(registration.pushManager.subscribe).not.toHaveBeenCalled();
    expect(request).not.toHaveBeenCalled();
  });
  it("undoes a fresh browser subscription if server registration fails", async () => {
    const { sub } = browser();
    await expect(
      enableNotifications(async () => {
        throw Error("unavailable");
      }),
    ).rejects.toThrow();
    expect(sub.unsubscribe).toHaveBeenCalled();
  });
  it("unsubscribes locally even when logout cannot reach the server", async () => {
    const { sub, setExisting } = browser();
    setExisting();
    await expect(
      disableNotifications(async () => {
        throw Error("offline");
      }),
    ).rejects.toThrow();
    expect(sub.unsubscribe).toHaveBeenCalled();
  });
  it("requires the current user and space server registration to report on", async () => {
    const { setExisting } = browser("granted");
    setExisting();
    expect(await notificationState(async () => ({ enabled: false }))).toBe(
      "off",
    );
    expect(await notificationState(async () => ({ enabled: true }))).toBe("on");
  });
});
