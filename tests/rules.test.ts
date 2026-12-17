import { beforeAll, afterAll, describe, it } from "vitest";
import {
  initializeTestEnvironment,
  assertFails,
  assertSucceeds,
  type RulesTestEnvironment,
} from "@firebase/rules-unit-testing";
import { readFileSync } from "node:fs";
import {
  doc,
  setDoc,
  getDoc,
  updateDoc,
  deleteDoc,
  writeBatch,
  collection,
  getDocs,
  serverTimestamp,
  Timestamp,
  onSnapshot,
} from "firebase/firestore";
const enabled = !!process.env.FIRESTORE_EMULATOR_HOST;
describe.skipIf(!enabled)("Firestore access boundaries", () => {
  let env: RulesTestEnvironment;
  const profile = {
    name: "Sample",
    city: "Seoul",
    country: "South Korea",
    timezone: "Asia/Seoul",
    latitude: 37.56,
    longitude: 126.97,
    color: "#849583",
    avatar: 0,
    activity: "idle",
    statusUpdatedAt: Timestamp.now(),
    callAvailable: false,
    availableUntil: null,
    message: "",
    serverUpdatedAt: Timestamp.now(),
  };
  const event = {
    id: "event",
    coupleId: "pair",
    createdBy: "alice",
    ownerId: "alice",
    eventType: "personal",
    title: "Test",
    allDay: true,
    localStartDate: "2026-12-10",
    localEndDate: "2026-12-10",
    startsAtUtc: "",
    endsAtUtc: "",
    inputTimezone: "Asia/Seoul",
    notes: "",
    updatedBy: "alice",
    serverUpdatedAt: serverTimestamp(),
  };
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
    await env.withSecurityRulesDisabled(async (ctx) => {
      const db = ctx.firestore();
      await setDoc(doc(db, "couples/pair"), {
        memberIds: ["alice", "bob"],
      });
      await setDoc(doc(db, "couples/pair/members/alice"), profile);
      await setDoc(doc(db, "couples/pair/members/bob"), profile);
    });
  });
  afterAll(async () => env?.cleanup());
  it("keeps wishes separate from couple metadata through edits, reveal and deletion", async () => {
    const client = (uid: string) =>
      env.authenticatedContext(uid, { email_verified: true }).firestore();
    const a = client("alice"),
      b = client("bob"),
      outsider = client("outsider");
    const path = "couples/pair/",
      meta = path + "stars/sky1",
      body = path + "wishes/sky1";
    const stamp = serverTimestamp();
    const data = {
      authorId: "alice",
      secret: true,
      created: stamp,
      updated: stamp,
      done: false,
      completed: null,
      x: 0.2,
      y: 0.5,
      angle: 0,
      depth: 0.3,
      seed: 3,
      scale: 1,
      color: "sage",
      eventId: "",
      memoryId: "",
    };
    const tx = writeBatch(a);
    tx.set(doc(a, meta), data);
    tx.set(doc(a, body), { authorId: "alice", body: "only mine" });
    await assertSucceeds(tx.commit());
    await assertSucceeds(getDoc(doc(a, body)));
    await assertSucceeds(getDoc(doc(b, meta)));
    await assertFails(getDoc(doc(b, body)));
    await assertFails(getDocs(collection(b, path + "wishes")));
    await assertFails(getDoc(doc(outsider, meta)));
    await assertFails(getDoc(doc(outsider, body)));
    await assertFails(
      updateDoc(doc(b, meta), { secret: false, updated: stamp }),
    );
    await assertFails(updateDoc(doc(b, body), { body: "edit" }));
    await assertFails(
      updateDoc(doc(a, meta), { body: "leak", updated: stamp }),
    );
    await assertFails(deleteDoc(doc(a, meta)));
    await assertSucceeds(updateDoc(doc(a, body), { body: "revised" }));
    await assertSucceeds(
      updateDoc(doc(a, meta), { secret: false, updated: stamp }),
    );
    await assertSucceeds(getDoc(doc(b, body)));
    await assertFails(getDoc(doc(outsider, body)));
    await assertFails(
      updateDoc(doc(a, meta), { secret: true, updated: stamp }),
    );
    await assertFails(updateDoc(doc(b, meta), { x: 0.8, updated: stamp }));
    await assertSucceeds(
      updateDoc(doc(b, meta), { done: true, completed: stamp, updated: stamp }),
    );
    const rm = writeBatch(a);
    rm.delete(doc(a, meta));
    rm.delete(doc(a, body));
    await assertSucceeds(rm.commit());
  });
  it("rejects unauthenticated and unrelated reads", async () => {
    await assertFails(
      getDoc(
        doc(
          env.unauthenticatedContext().firestore(),
          "couples/pair/members/alice",
        ),
      ),
    );
    await assertFails(
      getDoc(
        doc(
          env
            .authenticatedContext("mallory", {
              email: "mallory@example.test",
              email_verified: true,
            })
            .firestore(),
          "couples/pair/members/alice",
        ),
      ),
    );
  });
  it("prevents self-enrollment and changing another member", async () => {
    const db = env
      .authenticatedContext("bob", {
        email: "bob@example.test",
        email_verified: true,
      })
      .firestore();
    await assertFails(
      setDoc(doc(db, "couples/pair"), {
        memberIds: ["alice", "bob", "mallory"],
      }),
    );
    await assertFails(
      updateDoc(doc(db, "couples/pair/members/alice"), {
        name: "Changed",
        serverUpdatedAt: serverTimestamp(),
      }),
    );
  });
  it("allows own status and rejects invalid activity", async () => {
    const ref = doc(
      env
        .authenticatedContext("alice", {
          email: "alice@example.test",
          email_verified: true,
        })
        .firestore(),
      "couples/pair/members/alice",
    );
    await assertSucceeds(
      updateDoc(ref, {
        activity: "exercising",
        statusUpdatedAt: serverTimestamp(),
        serverUpdatedAt: serverTimestamp(),
      }),
    );
    await assertFails(
      updateDoc(ref, {
        activity: "tracking",
        statusUpdatedAt: serverTimestamp(),
        serverUpdatedAt: serverTimestamp(),
      }),
    );
  });
  it("blocks retired diary access without deleting existing documents", async () => {
    const path = "couples/pair/diaries/legacy";
    await env.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(doc(ctx.firestore(), path), { content: "Preserved record" });
    });
    for (const uid of ["alice", "bob"]) {
      const db = env
        .authenticatedContext(uid, { email_verified: true })
        .firestore();
      await assertFails(getDoc(doc(db, path)));
      await assertFails(setDoc(doc(db, path), { content: "Changed" }));
      await assertFails(deleteDoc(doc(db, path)));
    }
    await env.withSecurityRulesDisabled(async (ctx) => {
      const snap = await getDoc(doc(ctx.firestore(), path));
      if (snap.data()?.content !== "Preserved record")
        throw Error("Legacy record changed");
    });
  });
  it("shares new records only with verified members and routes edits through the Worker", async () => {
    const path = "couples/pair/memories/record";
    await env.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(doc(ctx.firestore(), path), {
        authorId: "alice",
        photoIds: [],
      });
    });
    for (const uid of ["alice", "bob"]) {
      const db = env
        .authenticatedContext(uid, { email_verified: true })
        .firestore();
      await assertSucceeds(getDoc(doc(db, path)));
      await assertFails(deleteDoc(doc(db, path)));
      await assertFails(
        setDoc(doc(db, path), { authorId: uid, photoIds: ["private"] }),
      );
    }
    const outsider = env
      .authenticatedContext("outsider", { email_verified: true })
      .firestore();
    await assertFails(getDoc(doc(outsider, path)));
  });
  it("protects personal events while allowing shared edits and preserving owner", async () => {
    const a = env
      .authenticatedContext("alice", {
        email: "alice@example.test",
        email_verified: true,
      })
      .firestore();
    const b = env
      .authenticatedContext("bob", {
        email: "bob@example.test",
        email_verified: true,
      })
      .firestore();
    await assertSucceeds(setDoc(doc(a, "couples/pair/events/event"), event));
    await assertFails(
      updateDoc(doc(b, "couples/pair/events/event"), {
        title: "No",
        updatedBy: "bob",
        serverUpdatedAt: serverTimestamp(),
      }),
    );
    await assertSucceeds(
      setDoc(doc(a, "couples/pair/events/shared"), {
        ...event,
        id: "shared",
        eventType: "shared",
      }),
    );
    await assertSucceeds(
      updateDoc(doc(b, "couples/pair/events/shared"), {
        title: "Yes",
        updatedBy: "bob",
        serverUpdatedAt: serverTimestamp(),
      }),
    );
    await assertFails(
      updateDoc(doc(b, "couples/pair/events/shared"), {
        ownerId: "bob",
        updatedBy: "bob",
        serverUpdatedAt: serverTimestamp(),
      }),
    );
  });
  it("denies every client access to server credentials", async () => {
    const db = env
      .authenticatedContext("alice", {
        email: "alice@example.test",
        email_verified: true,
      })
      .firestore();
    await assertFails(
      setDoc(doc(db, "shortcutCredentials/test"), { tokenHash: "test" }),
    );
    await assertFails(getDoc(doc(db, "pushSubscriptions/test")));
  });
  it("reserves invitations and connection changes for the server", async () => {
    const db = env
      .authenticatedContext("alice", { email_verified: true })
      .firestore();
    await assertFails(
      setDoc(doc(db, "userSpaces/alice"), { coupleId: "forged" }),
    );
    await assertFails(
      setDoc(doc(db, "invitations/forged"), { coupleId: "pair" }),
    );
    await assertFails(getDoc(doc(db, "invitations/known-code-hash")));
    await assertFails(
      updateDoc(doc(db, "couples/pair"), { memberIds: ["alice", "mallory"] }),
    );
    const unverified = env
      .authenticatedContext("alice", { email_verified: false })
      .firestore();
    await assertFails(getDoc(doc(unverified, "couples/pair/members/alice")));
  });
  it("streams status and notes from one member to the other", async () => {
    const a = env
      .authenticatedContext("alice", {
        email: "alice@example.test",
        email_verified: true,
      })
      .firestore();
    const b = env
      .authenticatedContext("bob", {
        email: "bob@example.test",
        email_verified: true,
      })
      .firestore();
    const receive = (path: string, field: string, value: string) =>
      new Promise<void>((resolve, reject) => {
        const timer = setTimeout(() => {
          stop();
          reject(Error("Realtime update timed out"));
        }, 10000);
        const stop = onSnapshot(
          doc(b, path),
          (snap) => {
            if (snap.data()?.[field] === value) {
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
    const status = receive("couples/pair/members/alice", "activity", "missing");
    await assertSucceeds(
      updateDoc(doc(a, "couples/pair/members/alice"), {
        activity: "missing",
        statusUpdatedAt: serverTimestamp(),
        serverUpdatedAt: serverTimestamp(),
      }),
    );
    await status;
    const sharedEvent = receive(
      "couples/pair/events/sync-event",
      "title",
      "Shared time",
    );
    await assertSucceeds(
      setDoc(doc(a, "couples/pair/events/sync-event"), {
        ...event,
        id: "sync-event",
        eventType: "shared",
        title: "Shared time",
      }),
    );
    await sharedEvent;
  });
});
