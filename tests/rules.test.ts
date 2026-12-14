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
  const diary = {
    id: "entry",
    coupleId: "pair",
    authorId: "alice",
    localDate: "2026-12-10",
    mood: "평온",
    title: "Test",
    content: "Sample only",
    createdAt: "2026-12-10T10:00:00.000Z",
    updatedAt: "2026-12-10T10:00:00.000Z",
    serverUpdatedAt: serverTimestamp(),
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
  it("lets partner read a diary, but blocks edits, deletes and author forgery", async () => {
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
    await assertSucceeds(setDoc(doc(a, "couples/pair/diaries/entry"), diary));
    await assertSucceeds(getDoc(doc(b, "couples/pair/diaries/entry")));
    await assertFails(
      updateDoc(doc(b, "couples/pair/diaries/entry"), {
        title: "Changed",
        serverUpdatedAt: serverTimestamp(),
      }),
    );
    await assertFails(deleteDoc(doc(b, "couples/pair/diaries/entry")));
    await assertFails(
      setDoc(doc(b, "couples/pair/diaries/forged"), { ...diary, id: "forged" }),
    );
    await assertFails(
      updateDoc(doc(a, "couples/pair/diaries/entry"), {
        authorId: "bob",
        serverUpdatedAt: serverTimestamp(),
      }),
    );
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
    const note = receive(
      "couples/pair/diaries/sync-note",
      "content",
      "Remember this",
    );
    await assertSucceeds(
      setDoc(doc(a, "couples/pair/diaries/sync-note"), {
        ...diary,
        id: "sync-note",
        mood: "",
        content: "Remember this",
      }),
    );
    await note;
  });
});
