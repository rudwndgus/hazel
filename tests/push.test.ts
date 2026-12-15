import { describe, it, expect, beforeAll, vi } from "vitest";
import { PushService, subscriptionInput } from "../worker/src/push";
import {
  str,
  list,
  FirestoreGateway,
  type Env,
  type Fields,
} from "../worker/src/firebase";
const b64 = (data: ArrayBuffer | Uint8Array) =>
  Buffer.from(
    data instanceof ArrayBuffer ? new Uint8Array(data) : data,
  ).toString("base64url");
let client: CryptoKeyPair,
  vapid: CryptoKeyPair,
  publicKey: string,
  privateKey: string,
  subscription: any;
beforeAll(async () => {
  client = await crypto.subtle.generateKey(
    { name: "ECDH", namedCurve: "P-256" },
    true,
    ["deriveBits"],
  );
  vapid = await crypto.subtle.generateKey(
    { name: "ECDSA", namedCurve: "P-256" },
    true,
    ["sign", "verify"],
  );
  publicKey = b64(await crypto.subtle.exportKey("raw", vapid.publicKey));
  privateKey = (await crypto.subtle.exportKey("jwk", vapid.privateKey)).d!;
  subscription = {
    endpoint: "https://fcm.googleapis.com/fcm/send/unit-test",
    keys: {
      p256dh: b64(await crypto.subtle.exportKey("raw", client.publicKey)),
      auth: b64(crypto.getRandomValues(new Uint8Array(16))),
    },
  };
});
function harness(status = 201) {
  const docs = new Map<string, { fields: Fields }>([
    [
      "userSpaces/receiver",
      { fields: { coupleId: str("aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa") } },
    ],
    [
      "couples/aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
      { fields: { memberIds: list(["sender", "receiver"]) } },
    ],
    [
      "couples/aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa/members/sender",
      {
        fields: {
          name: str("헤이즐"),
          activity: str("exercising"),
          callAvailable: { booleanValue: true },
        },
      },
    ],
  ]);
  const stored = new Map();
  const sent: { endpoint: string; init: RequestInit }[] = [];
  const db = {
    write: FirestoreGateway.prototype.write,
    name: (path: string) => path,
    get: async (path: string) => docs.get(path),
    commit: async (writes: any[]) => {
      for (const w of writes) {
        if (w.delete) docs.delete(w.delete);
        else docs.set(w.update.name, { fields: w.update.fields });
      }
    },
  } as unknown as FirestoreGateway;
  const state = {
    storage: {
      get: async (key: string) => stored.get(key),
      put: async (key: string, value: any) => stored.set(key, value),
    },
  } as unknown as ConstructorParameters<typeof PushService>[1];
  const env = {
    VAPID_PUBLIC_KEY: publicKey,
    VAPID_PRIVATE_KEY: privateKey,
  } as Env;
  const send = (async (endpoint: string, init: RequestInit) => {
    sent.push({ endpoint, init });
    return new Response(null, { status });
  }) as typeof fetch;
  return {
    docs,
    sent,
    db,
    state,
    env,
    service: new PushService(db, state, env, "receiver", send),
  };
}
async function hkdf(
  secret: Uint8Array,
  salt: Uint8Array,
  info: Uint8Array,
  size: number,
) {
  const key = await crypto.subtle.importKey(
    "raw",
    new Uint8Array(secret),
    "HKDF",
    false,
    ["deriveBits"],
  );
  return new Uint8Array(
    await crypto.subtle.deriveBits(
      {
        name: "HKDF",
        hash: "SHA-256",
        salt: new Uint8Array(salt),
        info: new Uint8Array(info),
      },
      key,
      size * 8,
    ),
  );
}
async function decrypt(body: Uint8Array) {
  const salt = body.slice(0, 16),
    pub = body.slice(21, 21 + body[20]);
  const remote = await crypto.subtle.importKey(
    "raw",
    pub,
    { name: "ECDH", namedCurve: "P-256" },
    false,
    [],
  );
  const shared = new Uint8Array(
    await crypto.subtle.deriveBits(
      { name: "ECDH", public: remote },
      client.privateKey,
      256,
    ),
  );
  const ua = new Uint8Array(
    await crypto.subtle.exportKey("raw", client.publicKey),
  );
  const info = new Uint8Array([
    ...new TextEncoder().encode("WebPush: info\0"),
    ...ua,
    ...pub,
  ]);
  const ikm = await hkdf(
    shared,
    new Uint8Array(Buffer.from(subscription.keys.auth, "base64url")),
    info,
    32,
  );
  const cek = await hkdf(
    ikm,
    salt,
    new TextEncoder().encode("Content-Encoding: aes128gcm\0"),
    16,
  );
  const nonce = await hkdf(
    ikm,
    salt,
    new TextEncoder().encode("Content-Encoding: nonce\0"),
    12,
  );
  const key = await crypto.subtle.importKey("raw", cek, "AES-GCM", false, [
    "decrypt",
  ]);
  const plain = new Uint8Array(
    await crypto.subtle.decrypt(
      { name: "AES-GCM", iv: nonce },
      key,
      body.slice(21 + body[20]),
    ),
  );
  let end = plain.length - 1;
  while (plain[end] === 0) end--;
  expect(plain[end]).toBe(2);
  return JSON.parse(new TextDecoder().decode(plain.slice(0, end)));
}
describe("private encrypted partner notifications", () => {
  it("recovers a missing device index only for the active registration", async () => {
    const { service, state, sent } = harness();
    await service.register(subscription);
    await state.storage.put("pushDevices", []);
    const event = { senderUid: "sender", coupleId: "a".repeat(32) };
    expect(
      await service.deliver(
        { ...event, id: "test", kind: "test" },
        subscription.endpoint,
      ),
    ).toEqual({ accepted: 1, failed: 0 });
    expect(await service.status(subscription.endpoint)).toEqual({
      enabled: true,
    });
    await service.deliver({ ...event, id: "new", kind: "call" });
    expect(sent).toHaveLength(2);
  });
  it("uses the Workers global receiver for activity and both call transitions", async () => {
    const { db, state, env, docs } = harness();
    const messages: string[] = [];
    vi.stubGlobal(
      "fetch",
      async function (this: unknown, _url: string, init: RequestInit) {
        if (this !== globalThis) throw TypeError("Illegal invocation");
        expect(init.headers).toMatchObject({ urgency: "high" });
        messages.push((await decrypt(init.body as Uint8Array)).body);
        return new Response(null, { status: 201 });
      },
    );
    try {
      const service = new PushService(db, state, env, "receiver");
      await service.register({
        ...subscription,
        endpoint: "https://web.push.apple.com/test",
      });
      const coupleId = "a".repeat(32);
      for (const id of ["activity", "off", "on"]) {
        docs.get(`couples/${coupleId}/members/sender`)!.fields.callAvailable = {
          booleanValue: id === "on",
        };
        expect(
          await service.deliver({
            id,
            senderUid: "sender",
            coupleId,
            kind: id === "activity" ? "activity" : "call",
          }),
        ).toEqual({ accepted: 1, failed: 0 });
      }
      expect(messages[0]).toContain("운동하고 있어요");
      expect(messages[1]).toContain("통화가 어려워요");
      expect(messages[2]).toContain("통화할 수 있어요");
    } finally {
      vi.unstubAllGlobals();
    }
  });
  it("rejects arbitrary network destinations and malformed subscription keys", () => {
    for (const endpoint of [
      "http://fcm.googleapis.com/x",
      "https://127.0.0.1/x",
      "https://fcm.googleapis.com.attacker.test/x",
      "https://user:pass@fcm.googleapis.com/x",
    ])
      expect(() => subscriptionInput({ ...subscription, endpoint })).toThrow();
    expect(() =>
      subscriptionInput({
        ...subscription,
        keys: { auth: "invalid", p256dh: "invalid" },
      }),
    ).toThrow();
  });
  it("sends decryptable aes128gcm with VAPID and avoids duplicate events", async () => {
    const { service, sent } = harness();
    await service.register(subscription);
    expect(await service.status(subscription.endpoint)).toEqual({
      enabled: true,
    });
    const event = {
      id: "one",
      senderUid: "sender",
      coupleId: "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
      kind: "activity",
    } as const;
    expect(await service.deliver(event)).toEqual({ accepted: 1, failed: 0 });
    expect(sent[0].init.redirect).toBe("manual");
    expect(sent[0].init.headers).toMatchObject({
      "content-encoding": "aes128gcm",
      authorization: expect.stringMatching(/^vapid t=/),
    });
    const message = await decrypt(sent[0].init.body as Uint8Array);
    expect(message.body).toContain("운동하고 있어요");
    expect(await service.deliver(event)).toEqual({ accepted: 0, failed: 0 });
    expect(sent).toHaveLength(1);
  });
  it("stops notifications after changing spaces and removes expired devices", async () => {
    const { service, docs, sent } = harness(410);
    await service.register(subscription);
    expect(
      await service.deliver({
        id: "expired",
        senderUid: "sender",
        coupleId: "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
        kind: "call",
      }),
    ).toEqual({ accepted: 0, failed: 0 });
    expect(await service.status(subscription.endpoint)).toEqual({
      enabled: false,
    });
    await service.register(subscription);
    docs.set("userSpaces/receiver", {
      fields: { coupleId: str("bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb") },
    });
    docs.set("couples/bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb", {
      fields: { memberIds: list(["receiver", "new-partner"]) },
    });
    expect(
      await service.deliver({
        id: "old-space",
        senderUid: "sender",
        coupleId: "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
        kind: "activity",
      }),
    ).toEqual({ accepted: 0, failed: 0 });
    expect(sent).toHaveLength(1);
  });
  it("does not deliver another user registry entry or report provider failure as success", async () => {
    const { service, docs, sent } = harness(503);
    await service.register(subscription);
    expect(
      await service.deliver({
        id: "failure",
        senderUid: "sender",
        coupleId: "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
        kind: "call",
      }),
    ).toEqual({ accepted: 0, failed: 1 });
    for (const [path, record] of docs)
      if (path.startsWith("pushDevices/"))
        record.fields.uid = str("another-user");
    expect(
      await service.deliver({
        id: "transferred",
        senderUid: "sender",
        coupleId: "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
        kind: "call",
      }),
    ).toEqual({ accepted: 0, failed: 0 });
    expect(sent).toHaveLength(1);
  });
});

it("routes encrypted calendar and photo notices only to the partner and honors calendar preferences", async () => {
  const { service, sent, state } = harness();
  await service.register(subscription);
  for (const kind of ["event", "photo"] as const) {
    const url =
      "./#/calendar?date=2026-12-15&" + kind + "=" + crypto.randomUUID();
    const event = {
      id: kind,
      kind,
      url,
      senderUid: "sender",
      coupleId: "a".repeat(32),
    };
    await service.deliver({ ...event, senderUid: "receiver" });
    await service.deliver({ ...event, coupleId: "b".repeat(32) });
    await service.deliver(event);
    await service.deliver(event);
    const message = await decrypt(sent.at(-1)!.init.body as Uint8Array);
    expect(message.url).toBe(url);
    expect(message.body).toContain(
      kind === "event" ? "일정을 추가했어요" : "사진을 올렸어요",
    );
  }
  await state.storage.put("calendarAlerts", false);
  await service.deliver({
    id: "muted",
    kind: "event",
    senderUid: "sender",
    coupleId: "a".repeat(32),
  });
  expect(sent).toHaveLength(2);
});
import { calendarApi } from "../worker/src/calendar";
import { memoryApi } from "../worker/src/memories";
it("announces each new calendar entry and one batch of new photos only after commit", async () => {
  const { db } = harness();
  db.transact = async (action) => {
    const { result, writes } = await action("test");
    await db.commit(writes);
    return result;
  };
  const notify = vi.fn(),
    id = crypto.randomUUID(),
    date = "2026-12-15";
  const event = {
    title: "Lunch",
    notes: "",
    inputTimezone: "UTC",
    allDay: true,
    localStartDate: date,
    localEndDate: date,
  };
  for (const eventType of ["personal", "shared"]) {
    const eventId = crypto.randomUUID();
    for (let i = 0; i < 2; i++)
      await calendarApi(
        db,
        "receiver",
        "POST",
        eventId,
        { ...event, eventType },
        notify,
      );
    expect(notify).toHaveBeenLastCalledWith(
      "a".repeat(32),
      ["sender", "receiver"],
      "event",
      date,
      eventId,
    );
  }
  expect(notify).toHaveBeenCalledTimes(2);
  const env = {
    PHOTOS: {
      prepare: () => ({
        bind: () => ({ first: async () => ({}), run: async () => ({}) }),
      }),
    },
  } as unknown as Env;
  const save = (photoIds: string[]) =>
    memoryApi(
      new Request("https://example.test/v1/memories/" + id, {
        method: "POST",
        body: JSON.stringify({
          title: "Day",
          content: "",
          mood: "",
          localDate: date,
          photoIds,
        }),
      }),
      env,
      "receiver",
      db,
      notify,
    );
  const a = crypto.randomUUID(),
    b = crypto.randomUUID();
  await save([]);
  await save([a, b]);
  await save([b, a]);
  await save([a]);
  expect(notify).toHaveBeenCalledTimes(3);
  expect(notify).toHaveBeenLastCalledWith(
    "a".repeat(32),
    ["sender", "receiver"],
    "photo",
    date,
    id,
  );
  vi.spyOn(db, "commit").mockRejectedValueOnce(new Error("not saved"));
  await expect(save([a, b])).rejects.toThrow("not saved");
  expect(notify).toHaveBeenCalledTimes(3);
});
