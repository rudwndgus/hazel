import { beforeAll, afterAll, describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import {
  initializeTestEnvironment,
  assertFails,
  assertSucceeds,
  type RulesTestEnvironment,
} from "@firebase/rules-unit-testing";
import {
  doc,
  getDoc,
  setDoc,
  serverTimestamp,
  onSnapshot,
} from "firebase/firestore";
import {
  FirestoreGateway,
  digest,
  text,
  strings,
  timestamp,
  type Env,
} from "../worker/src/firebase";
import { Spaces, normalizeCode, profileInput } from "../worker/src/spaces";
const enabled = !!process.env.FIRESTORE_EMULATOR_HOST;
describe("invitation inputs", () => {
  it("accepts a copied code and rejects malformed codes", () => {
    expect(normalizeCode("abcde-fghjk-lmnpq-rstuv")).toBe(
      "ABCDEFGHJKLMNPQRSTUV",
    );
    expect(() => normalizeCode("wrong")).toThrow("다시 확인");
    expect(() => profileInput({ name: "a", city: "toString" })).toThrow("도시");
  });
});
describe.skipIf(!enabled)("server-owned invitation transactions", () => {
  let env: RulesTestEnvironment, db: FirestoreGateway, spaces: Spaces;
  const profile = { name: "나", city: "Seoul" };
  beforeAll(async () => {
    const [host, port] = process.env.FIRESTORE_EMULATOR_HOST!.split(":");
    env = await initializeTestEnvironment({
      projectId: "demo-hazel",
      firestore: {
        host,
        port: Number(port),
        rules: readFileSync("firebase/firestore.rules", "utf8"),
      },
    });
    await env.clearFirestore();
    db = new FirestoreGateway(
      { FIREBASE_PROJECT_ID: "demo-hazel" } as Env,
      async () => "owner",
      `http://${host}:${port}/v1/projects/demo-hazel/databases/(default)/documents`,
    );
    spaces = new Spaces(db);
  });
  afterAll(async () => env?.cleanup());
  it("creates an independent random space and stores only an invitation hash", async () => {
    const result = await spaces.create("creator", profile);
    expect(result.coupleId).toMatch(/^[a-f0-9]{32}$/);
    expect(result.invite.code).toMatch(/^[A-Z2-9]{5}(?:-[A-Z2-9]{5}){3}$/);
    const hash = await digest(normalizeCode(result.invite.code)),
      invite = await db.get("invitations/" + hash);
    expect(text(invite, "coupleId")).toBe(result.coupleId);
    expect(invite?.fields).not.toHaveProperty("code");
    expect(
      strings(await db.get("couples/" + result.coupleId), "memberIds"),
    ).toEqual(["creator"]);
    expect(Date.parse(result.invite.expiresAt) - Date.now()).toBeGreaterThan(
      23 * 3600000,
    );
    await expect(spaces.create("creator", profile)).rejects.toMatchObject({
      status: 409,
    });
  });
  it("requires authentication and membership even when the invite code is known", async () => {
    const result = await spaces.create("privacy-owner", profile),
      hash = await digest(normalizeCode(result.invite.code));
    const guest = env
      .authenticatedContext("privacy-guest", { email_verified: true })
      .firestore();
    await assertFails(getDoc(doc(guest, "couples/" + result.coupleId)));
    await assertFails(getDoc(doc(guest, "invitations/" + hash)));
    await assertFails(
      getDoc(
        doc(env.unauthenticatedContext().firestore(), "invitations/" + hash),
      ),
    );
    await spaces.accept("privacy-guest", {
      ...profile,
      code: result.invite.code,
    });
    await assertSucceeds(
      getDoc(doc(guest, `couples/${result.coupleId}/members/privacy-owner`)),
    );
    await assertFails(getDoc(doc(guest, "invitations/" + hash)));
    await assertFails(getDoc(doc(guest, "userSpaces/privacy-owner")));
    await spaces.create("other-space-member", profile);
    const other = env
      .authenticatedContext("other-space-member", { email_verified: true })
      .firestore();
    await assertFails(
      getDoc(doc(other, `couples/${result.coupleId}/members/privacy-owner`)),
    );
    await expect(
      spaces.accept("reuse-guest", { ...profile, code: result.invite.code }),
    ).rejects.toMatchObject({ status: 409 });
  });
  it("accepts exactly one of two simultaneous recipients", async () => {
    const result = await spaces.create("race-owner", profile);
    const attempts = await Promise.allSettled(
      ["race-first", "race-second"].map((uid) =>
        spaces.accept(uid, { ...profile, code: result.invite.code }),
      ),
    );
    expect(attempts.filter((a) => a.status === "fulfilled")).toHaveLength(1);
    expect(attempts.filter((a) => a.status === "rejected")).toHaveLength(1);
    const members = strings(
      await db.get("couples/" + result.coupleId),
      "memberIds",
    );
    expect(members).toHaveLength(2);
    const losing = members.includes("race-first")
      ? "race-second"
      : "race-first";
    expect(await db.get("userSpaces/" + losing)).toBeUndefined();
  });
  it("prevents one account joining two spaces concurrently", async () => {
    const left = await spaces.create("left-owner", profile),
      right = await spaces.create("right-owner", profile);
    const attempts = await Promise.allSettled(
      [left, right].map((result) =>
        spaces.accept("one-guest", { ...profile, code: result.invite.code }),
      ),
    );
    expect(attempts.filter((a) => a.status === "fulfilled")).toHaveLength(1);
    const counts = await Promise.all(
      [left, right].map(
        async (result) =>
          strings(await db.get("couples/" + result.coupleId), "memberIds")
            .length,
      ),
    );
    expect(counts.sort()).toEqual([1, 2]);
  });
  it("rejects expired and revoked invitations without adding a member", async () => {
    const expired = await spaces.create("expired-owner", profile),
      hash = await digest(normalizeCode(expired.invite.code));
    await db.commit([
      db.write(
        "invitations/" + hash,
        { expiresAt: timestamp(Date.now() - 1) },
        { mask: ["expiresAt"] },
      ),
    ]);
    await expect(
      spaces.accept("expired-guest", { ...profile, code: expired.invite.code }),
    ).rejects.toMatchObject({ status: 410 });
    expect(await db.get("userSpaces/expired-guest")).toBeUndefined();
    const old = await spaces.create("renew-owner", profile),
      fresh = await spaces.invite("renew-owner");
    expect(fresh.invite.code).not.toBe(old.invite.code);
    const oldDoc = await db.get(
      "invitations/" + (await digest(normalizeCode(old.invite.code))),
    );
    expect(oldDoc?.fields.revokedAt?.timestampValue).toBeTruthy();
    await expect(
      spaces.accept("old-guest", { ...profile, code: old.invite.code }),
    ).rejects.toMatchObject({ status: 410 });
    await spaces.accept("new-guest", { ...profile, code: fresh.invite.code });
    await expect(spaces.invite("renew-owner")).rejects.toMatchObject({
      status: 409,
    });
  });
  it("disconnects both members without deleting records and allows fresh spaces", async () => {
    const result = await spaces.create("disconnect-owner", profile);
    await spaces.accept("disconnect-peer", {
      ...profile,
      code: result.invite.code,
    });
    await expect(
      spaces.disconnect("outsider", result.coupleId),
    ).rejects.toMatchObject({ status: 409 });
    await spaces.disconnect("disconnect-peer", result.coupleId);
    expect(await db.get("userSpaces/disconnect-owner")).toBeUndefined();
    expect(await db.get("userSpaces/disconnect-peer")).toBeUndefined();
    expect(
      strings(await db.get(`couples/${result.coupleId}`), "memberIds"),
    ).toEqual([]);
    expect(
      await db.get(`couples/${result.coupleId}/members/disconnect-owner`),
    ).toBeDefined();
    for (const uid of ["disconnect-owner", "disconnect-peer"]) {
      const client = env
        .authenticatedContext(uid, { email_verified: true })
        .firestore();
      await assertFails(
        getDoc(
          doc(client, `couples/${result.coupleId}/members/disconnect-owner`),
        ),
      );
    }
    const fresh = await spaces.create("disconnect-owner", profile);
    await expect(
      spaces.disconnect("disconnect-owner", result.coupleId),
    ).rejects.toMatchObject({ status: 409 });
    expect(text(await db.get("userSpaces/disconnect-owner"), "coupleId")).toBe(
      fresh.coupleId,
    );
    await spaces.accept("disconnect-peer", {
      ...profile,
      code: fresh.invite.code,
    });
  });
  it("disconnects a waiting space and invalidates its active invitation", async () => {
    const result = await spaces.create("waiting-owner", profile);
    await spaces.disconnect("waiting-owner", result.coupleId);
    await expect(
      spaces.accept("waiting-guest", { ...profile, code: result.invite.code }),
    ).rejects.toMatchObject({ status: 410 });
    expect(await db.get("userSpaces/waiting-guest")).toBeUndefined();
  });
  it("atomically resolves disconnect racing with invitation acceptance", async () => {
    const result = await spaces.create("disconnect-race-owner", profile);
    const attempts = await Promise.allSettled([
      spaces.disconnect("disconnect-race-owner", result.coupleId),
      spaces.accept("disconnect-race-peer", {
        ...profile,
        code: result.invite.code,
      }),
    ]);
    expect(attempts[0].status).toBe("fulfilled");
    expect(await db.get("userSpaces/disconnect-race-owner")).toBeUndefined();
    expect(await db.get("userSpaces/disconnect-race-peer")).toBeUndefined();
    expect(
      strings(await db.get(`couples/${result.coupleId}`), "memberIds"),
    ).toEqual([]);
  });
  it("shares an event in realtime after server-validated connection", async () => {
    const result = await spaces.create("event-owner", profile);
    await spaces.accept("event-guest", {
      ...profile,
      code: result.invite.code,
    });
    const owner = env
        .authenticatedContext("event-owner", { email_verified: true })
        .firestore(),
      guest = env
        .authenticatedContext("event-guest", { email_verified: true })
        .firestore();
    const path = `couples/${result.coupleId}/events/real-event`;
    const received = new Promise<void>((resolve, reject) => {
      const timer = setTimeout(() => {
        stop();
        reject(Error("Realtime timeout"));
      }, 10000);
      const stop = onSnapshot(
        doc(guest, path),
        (snapshot) => {
          if (snapshot.data()?.title === "A shared event") {
            clearTimeout(timer);
            stop();
            resolve();
          }
        },
        (error) => {
          clearTimeout(timer);
          stop();
          reject(error);
        },
      );
    });
    await assertSucceeds(
      setDoc(doc(owner, path), {
        id: "real-event",
        coupleId: result.coupleId,
        createdBy: "event-owner",
        ownerId: "event-owner",
        updatedBy: "event-owner",
        eventType: "shared",
        title: "A shared event",
        allDay: true,
        localStartDate: "2026-12-14",
        localEndDate: "2026-12-14",
        startsAtUtc: "",
        endsAtUtc: "",
        inputTimezone: "Asia/Seoul",
        notes: "",
        serverUpdatedAt: serverTimestamp(),
      }),
    );
    await received;
  });
});
