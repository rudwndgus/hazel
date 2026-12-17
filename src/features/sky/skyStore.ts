import { useEffect, useState } from "react";
import {
  collection,
  doc,
  onSnapshot,
  serverTimestamp,
  runTransaction,
  query,
  where,
  Timestamp,
  getDocFromServer,
} from "firebase/firestore";
import { db, useStore } from "../../lib/store";
export type Star = {
  id: string;
  authorId: string;
  secret: boolean;
  done: boolean;
  created: Timestamp;
  updated: Timestamp;
  completed: Timestamp | null;
  x: number;
  y: number;
  depth: number;
  scale: number;
  seed: number;
  angle: number;
  color: "rose" | "sage";
  eventId: string;
  memoryId: string;
  eventDate?: string;
  memoryDate?: string;
};
const key = "hazel.sky.local";
type Local = Record<string, { star: Star; body: string }>;
const local = (): Local => JSON.parse(localStorage.getItem(key) || "{}");
export function place(stars: Star[]) {
  let best = -1,
    x = 0.5,
    y = 0.47;
  for (let i = 0; i < 64; i++) {
    const a = 0.105 + 0.77 * Math.random(),
      b = 0.1 + 0.8 * Math.random();
    if (a > 0.79 && b > 0.21 && b < 0.72) continue;
    const d = stars.length
      ? stars.reduce((m, s) => Math.min(m, (s.x - a) ** 2 + (s.y - b) ** 2), 1)
      : -((a - 0.5) ** 2) - (b - 0.45) ** 2;
    if (d > best) {
      x = a;
      y = b;
      best = d;
    }
  }
  return {
    x,
    y,
    depth: Math.random(),
    angle: Math.random() * 1.2 - 0.6,
    scale: 0.88 + Math.random() * 0.25,
    seed: crypto.getRandomValues(new Uint32Array(1))[0],
  };
}
export function useSky(mine: boolean) {
  const { me, partner, coupleId, demo } = useStore(),
    root = "couples/" + coupleId;
  const [stars, set] = useState<Star[]>([]),
    [texts, put] = useState<Record<string, string>>({}),
    [error, warn] = useState(""),
    [rev, retry] = useState(0);
  const [ready, loaded] = useState(false);
  const refresh = () => {
    loaded(true);
    const rows = Object.values(local());
    set(rows.map((i) => i.star));
    put(
      Object.fromEntries(
        rows
          .filter((i) => i.star.authorId === me.id)
          .map((i) => [i.star.id, i.body]),
      ),
    );
  };
  useEffect(() => {
    if (demo) {
      refresh();
      window.addEventListener("storage", refresh);
      return () => window.removeEventListener("storage", refresh);
    }
    const fail = () => {
      loaded(false);
      set([]);
      put({});
      warn("하늘에 연결하지 못했어요.");
    };
    const off = onSnapshot(
      collection(db!, root + "/stars"),
      { includeMetadataChanges: true },
      (snap) => {
        if (!snap.metadata.hasPendingWrites && !snap.metadata.fromCache) {
          loaded(true);
          set(snap.docs.map((d) => ({ ...d.data(), id: d.id }) as Star));
          warn("");
        }
      },
      fail,
    );
    return off;
  }, [rev]);
  useEffect(() => {
    if (!mine || demo) return;
    return onSnapshot(
      query(collection(db!, root + "/wishes"), where("authorId", "==", me.id)),
      (snap) =>
        put(Object.fromEntries(snap.docs.map((d) => [d.id, d.data().body]))),
      () => warn("내 별을 불러오지 못했어요."),
    );
  }, [mine, rev]);
  const meta = (id: string) => doc(db!, root + "/stars/" + id),
    wish = (id: string) => doc(db!, root + "/wishes/" + id);
  async function read(s: Star): Promise<string> {
    if (s.secret && s.authorId !== me.id) return "";
    if (demo) return local()[s.id].body;
    const d = await getDocFromServer(wish(s.id));
    if (!d.exists()) throw Error();
    return d.data().body;
  }
  async function create(body: string, secret: boolean) {
    const id = crypto.randomUUID(),
      now = Timestamp.now();
    const data: Omit<Star, "id"> = {
      authorId: me.id,
      created: now,
      updated: now,
      secret,
      done: false,
      completed: null,
      color: me.id < partner.id ? "sage" : "rose",
      eventId: "",
      memoryId: "",
      ...place(stars),
    };
    const star = { ...data, id };
    if (demo) {
      localStorage.setItem(
        key,
        JSON.stringify({ ...local(), [id]: { star, body } }),
      );
      refresh();
    } else
      await runTransaction(db!, async (tx) => {
        tx.set(meta(id), {
          ...data,
          created: serverTimestamp(),
          updated: serverTimestamp(),
        });
        tx.set(wish(id), { body, authorId: me.id });
      });
    return star;
  }
  async function change(
    id: string,
    patch: Partial<Star> | null,
    body?: string,
  ) {
    if (demo) {
      const rows = local();
      if (!patch) delete rows[id];
      else {
        Object.assign(rows[id].star, patch, { updated: Timestamp.now() });
        if (body) rows[id].body = body;
      }
      localStorage.setItem(key, JSON.stringify(rows));
      refresh();
      return;
    }
    await runTransaction(db!, async (tx) => {
      const s = await tx.get(meta(id));
      if (!s.exists()) throw Error();
      if (!patch) {
        tx.delete(meta(id));
        tx.delete(wish(id));
        return;
      }
      tx.update(meta(id), {
        ...patch,
        ...(patch.done ? { completed: serverTimestamp() } : {}),
        updated: serverTimestamp(),
      });
      if (body) tx.set(wish(id), { body, authorId: me.id });
    });
  }
  return {
    stars,
    texts,
    error,
    ready,
    reload: () => retry((v) => v + 1),
    read,
    create,
    change,
  };
}
