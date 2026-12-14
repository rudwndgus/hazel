import { describe, it, expect, vi } from "vitest";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
describe("background notification display and navigation", () => {
  it("displays the server message and opens the HAZEL window on tap", async () => {
    const handlers: Record<string, (event: any) => void> = {};
    const showNotification = vi.fn(async () => {}),
      navigate = vi.fn(async () => {}),
      focus = vi.fn(async () => {});
    const scope = "https://rudwndgus.github.io/hazel/";
    const self = {
      registration: { scope, showNotification },
      clients: { matchAll: async () => [{ url: scope, navigate, focus }] },
      addEventListener: (name: string, fn: any) => {
        handlers[name] = fn;
      },
    };
    runInNewContext(readFileSync("public/sw.js", "utf8"), { self, URL });
    let pending: Promise<unknown> = Promise.resolve();
    handlers.push({
      data: {
        json: () => ({
          body: "상대방이 지금 통화할 수 있어요.",
          tag: "hazel-call",
          url: "https://untrusted.test/",
        }),
      },
      waitUntil: (promise: Promise<unknown>) => {
        pending = promise;
      },
    });
    await pending;
    expect(showNotification).toHaveBeenCalledWith(
      "HAZEL",
      expect.objectContaining({
        body: "상대방이 지금 통화할 수 있어요.",
        tag: "hazel-call",
        data: { url: scope + "#/" },
      }),
    );
    const close = vi.fn();
    handlers.notificationclick({
      notification: { close },
      waitUntil: (promise: Promise<unknown>) => {
        pending = promise;
      },
    });
    await pending;
    expect(close).toHaveBeenCalled();
    expect(navigate).toHaveBeenCalledWith(scope + "#/");
    expect(focus).toHaveBeenCalled();
  });
});
