const VERSION = "hazel-v7";
self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(VERSION)
      .then((cache) =>
        cache.addAll([
          "./",
          "./index.html",
          "./icon.svg",
          "./manifest.webmanifest",
        ]),
      ),
  );
  self.skipWaiting();
});
self.addEventListener("activate", (event) =>
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key !== VERSION)
            .map((key) => caches.delete(key)),
        ),
      )
      .then(() => self.clients.claim()),
  ),
);
self.addEventListener("fetch", (event) => {
  const url = new URL(event.request.url);
  if (
    event.request.method !== "GET" ||
    url.origin !== self.location.origin ||
    url.pathname.includes("/__/")
  )
    return;
  event.respondWith(
    fetch(event.request)
      .then((response) => {
        if (
          response.ok &&
          (event.request.mode === "navigate" ||
            /\.(js|css|webp|png|svg|webmanifest)$/.test(url.pathname))
        ) {
          const copy = response.clone();
          caches.open(VERSION).then((cache) => cache.put(event.request, copy));
        }
        return response;
      })
      .catch(() =>
        caches
          .match(event.request)
          .then(
            (cached) =>
              cached ||
              (event.request.mode === "navigate"
                ? caches.match("./index.html")
                : Response.error()),
          ),
      ),
  );
});
self.addEventListener("push", (event) => {
  let message;
  try {
    message = event.data?.json();
  } catch {
    return;
  }
  if (!message || typeof message.body !== "string") return;
  const scope = self.registration.scope;
  const route = typeof message.url === "string" &&
    /^\.\/#\/calendar\?date=\d{4}-\d{2}-\d{2}&(?:event|photo)=[a-f0-9-]{36}$/.test(message.url)
    ? message.url : "./#/";
  event.waitUntil(
    self.registration.showNotification("HAZEL", {
      body: message.body.slice(0, 240),
      icon: new URL("icon-192.png", scope).href,
      badge: new URL("icon.svg", scope).href,
      tag: ["hazel-activity", "hazel-call", "hazel-test", "hazel-reminder","hazel-photo","hazel-event"].includes(message.tag)
        ? message.tag
        : "hazel-update",
      renotify: true,
      data: { url: new URL(route, scope).href },
    }),
  );
});
self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const home = new URL("./#/", self.registration.scope).href;
  const clicked = event.notification.data?.url;
  const url = typeof clicked === "string" && clicked.startsWith(home) ? clicked : home;
  event.waitUntil(
    self.clients
      .matchAll({ type: "window", includeUncontrolled: true })
      .then(async (windows) => {
        const existing = windows.find((client) =>
          client.url.startsWith(self.registration.scope),
        );
        if (existing) {
          await existing.navigate(url);
          return existing.focus();
        }
        return self.clients.openWindow(url);
      }),
  );
});
