import {
  createContext,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";
import { initializeApp } from "firebase/app";
import {
  getAuth,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signOut,
  type User,
} from "firebase/auth";
import {
  getFirestore,
  collection,
  doc,
  onSnapshot,
  setDoc,
  deleteDoc,
  query,
  where,
  getDocs,
  serverTimestamp,
  type Firestore,
} from "firebase/firestore";
import { DateTime } from "luxon";
import type {
  CalendarEvent,
  Diary,
  LocalData,
  Person,
  Preferences,
} from "../types";
const KEY = "hazel-demo-v1";
const now = new Date().toISOString();
export const defaults: LocalData = {
  people: [
    {
      id: "me",
      name: "나",
      city: "New York",
      country: "United States",
      timezone: "America/New_York",
      latitude: 40.7128,
      longitude: -74.006,
      color: "#7890a4",
      avatar: 0,
      activity: "relaxing",
      statusUpdatedAt: now,
      callAvailable: false,
      availableUntil: null,
      message: "지금 통화할 수 있어. 편하게 연락해",
    },
    {
      id: "partner",
      name: "너",
      city: "Seoul",
      country: "South Korea",
      timezone: "Asia/Seoul",
      latitude: 37.5665,
      longitude: 126.978,
      color: "#b9828b",
      avatar: 1,
      activity: "studying",
      statusUpdatedAt: now,
      callAvailable: false,
      availableUntil: null,
      message: "목소리 듣고 싶어",
    },
  ],
  diaries: [],
  events: [],
  preferences: {
    temperatureUnit: "c",
    timeFormat: "24",
    motion: true,
    sound: false,
  },
};
function readLocal(): LocalData {
  try {
    const stored = JSON.parse(localStorage.getItem(KEY) || "null");
    if (
      stored &&
      stored.people?.length === 2 &&
      Array.isArray(stored.diaries) &&
      Array.isArray(stored.events)
    )
      return {
        ...defaults,
        ...stored,
        preferences: { ...defaults.preferences, ...stored.preferences },
      };
  } catch {}
  return structuredClone(defaults);
}
const env = import.meta.env;
export const liveConfigured = !!(
  env.VITE_FIREBASE_API_KEY &&
  env.VITE_FIREBASE_PROJECT_ID &&
  env.VITE_FIREBASE_AUTH_DOMAIN &&
  env.VITE_FIREBASE_APP_ID &&
  env.VITE_COUPLE_ID
);
const firebaseApp = liveConfigured
  ? initializeApp({
      apiKey: env.VITE_FIREBASE_API_KEY,
      projectId: env.VITE_FIREBASE_PROJECT_ID,
      authDomain: env.VITE_FIREBASE_AUTH_DOMAIN,
      appId: env.VITE_FIREBASE_APP_ID,
    })
  : null;
const auth = firebaseApp ? getAuth(firebaseApp) : null;
const db: Firestore | null = firebaseApp ? getFirestore(firebaseApp) : null;
const root = `couples/${env.VITE_COUPLE_ID}`;
type ContextValue = {
  data: LocalData;
  me: Person;
  partner: Person;
  demo: boolean;
  user: User | null;
  authReady: boolean;
  error: string;
  setError: (v: string) => void;
  login: (email: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  enterDemo: () => void;
  updatePerson: (patch: Partial<Person>) => Promise<void>;
  setPreferences: (p: Partial<Preferences>) => void;
  saveDiary: (entry: Diary) => Promise<void>;
  removeDiary: (id: string) => Promise<void>;
  saveEvent: (entry: CalendarEvent) => Promise<void>;
  removeEvent: (id: string) => Promise<void>;
  setScope: (tab: string, month: string) => void;
  exportData: () => Promise<void>;
};
const Context = createContext<ContextValue | null>(null);
export function Store({ children }: { children: ReactNode }) {
  const [local, setLocal] = useState(readLocal);
  const [remote, setRemote] = useState<LocalData>({
    ...defaults,
    people: [],
    diaries: [],
    events: [],
  });
  const [user, setUser] = useState<User | null>(null);
  const [demo, setDemo] = useState(!liveConfigured);
  const [authReady, setAuthReady] = useState(!auth);
  const [error, setError] = useState("");
  const [scope, setScopeState] = useState({
    tab: "window",
    month: DateTime.now().toFormat("yyyy-MM"),
  });
  const [visible, setVisible] = useState(!document.hidden);
  useEffect(() => {
    try {
      localStorage.setItem(KEY, JSON.stringify(local));
    } catch {
      setError("저장 공간이 부족해요. 기록을 백업한 뒤 공간을 비워주세요.");
    }
  }, [local]);
  useEffect(() => {
    if (!auth) return;
    return onAuthStateChanged(auth, (u) => {
      setUser(u);
      setAuthReady(true);
    });
  }, []);
  useEffect(() => {
    const handler = () => setVisible(!document.hidden);
    document.addEventListener("visibilitychange", handler);
    return () => document.removeEventListener("visibilitychange", handler);
  }, []);
  useEffect(() => {
    if (!user || demo || !db || !visible) return;
    const unsubscribe = onSnapshot(
      collection(db, `${root}/members`),
      (snap) => {
        if (snap.metadata.hasPendingWrites) return;
        const people = snap.docs.map(
          (d) =>
            ({
              ...d.data(),
              id: d.id,
              statusUpdatedAt:
                d.data().statusUpdatedAt?.toDate?.().toISOString() ||
                d.data().statusUpdatedAt,
            }) as Person,
        );
        setRemote((old) => ({ ...old, people }));
        if (!people.some((p) => p.id === user.uid))
          setError("아직 연결된 공간이 없어요.");
      },
      () =>
        setError("우리의 공간을 불러오지 못했어요. 잠시 후 다시 시도해주세요."),
    );
    return unsubscribe;
  }, [user, demo, visible]);
  useEffect(() => {
    if (!user || demo || !db || !visible || scope.tab === "window") return;
    const monthStart = DateTime.fromISO(`${scope.month}-01`);
    if (scope.tab === "diary")
      return onSnapshot(
        query(
          collection(db, `${root}/diaries`),
          where("localDate", ">=", monthStart.toISODate()),
          where("localDate", "<", monthStart.plus({ months: 1 }).toISODate()),
        ),
        (snap) =>
          setRemote((old) => ({
            ...old,
            diaries: snap.docs.map((d) => ({ ...d.data(), id: d.id }) as Diary),
          })),
        () => setError("일기를 불러오지 못했어요."),
      );
    if (scope.tab === "calendar")
      return onSnapshot(
        query(
          collection(db, `${root}/events`),
          where(
            "localEndDate",
            ">=",
            monthStart.minus({ days: 2 }).toISODate(),
          ),
          where(
            "localStartDate",
            "<=",
            monthStart.endOf("month").plus({ days: 2 }).toISODate(),
          ),
        ),
        (snap) =>
          setRemote((old) => ({
            ...old,
            events: snap.docs.map(
              (d) => ({ ...d.data(), id: d.id }) as CalendarEvent,
            ),
          })),
        () => setError("일정을 불러오지 못했어요. 잠시 후 다시 시도해주세요."),
      );
  }, [user, demo, visible, scope]);
  const data = demo ? local : { ...remote, preferences: local.preferences };
  const me =
    data.people.find((p) => p.id === (demo ? "me" : user?.uid)) ||
    defaults.people[0];
  const partner = data.people.find((p) => p.id !== me.id) || {
    ...defaults.people[1],
    name: "상대방",
  };
  const assertOnline = () => {
    if (!navigator.onLine) throw new Error("인터넷 연결을 확인해주세요.");
    if (!user || !remote.people.some((p) => p.id === user.uid))
      throw new Error("상대방과의 연결을 확인해주세요.");
  };
  const updatePerson = async (patch: Partial<Person>) => {
    const safe = { ...patch };
    delete safe.id;
    if (demo) {
      setLocal((old) => ({
        ...old,
        people: old.people.map((p) => (p.id === "me" ? { ...p, ...safe } : p)),
      }));
      return;
    }
    assertOnline();
    await setDoc(
      doc(db!, `${root}/members/${user!.uid}`),
      {
        ...safe,
        ...(safe.activity ? { statusUpdatedAt: serverTimestamp() } : {}),
        serverUpdatedAt: serverTimestamp(),
      },
      { merge: true },
    );
  };
  const saveDiary = async (entry: Diary) => {
    if (entry.authorId !== me.id)
      throw new Error("내 일기만 수정할 수 있어요.");
    if (demo) {
      setLocal((old) => ({
        ...old,
        diaries: [...old.diaries.filter((d) => d.id !== entry.id), entry],
      }));
      return;
    }
    assertOnline();
    await setDoc(doc(db!, `${root}/diaries/${entry.id}`), {
      ...entry,
      coupleId: env.VITE_COUPLE_ID,
      serverUpdatedAt: serverTimestamp(),
    });
  };
  const removeDiary = async (id: string) => {
    if (data.diaries.find((d) => d.id === id)?.authorId !== me.id)
      throw new Error("내 일기만 삭제할 수 있어요.");
    if (demo) {
      setLocal((old) => ({
        ...old,
        diaries: old.diaries.filter((d) => d.id !== id),
      }));
      return;
    }
    assertOnline();
    await deleteDoc(doc(db!, `${root}/diaries/${id}`));
  };
  const saveEvent = async (entry: CalendarEvent) => {
    const existing = data.events.find((e) => e.id === entry.id);
    if (
      existing &&
      existing.eventType !== "shared" &&
      existing.ownerId !== me.id
    )
      throw new Error("내 일정만 수정할 수 있어요.");
    if (demo) {
      setLocal((old) => ({
        ...old,
        events: [...old.events.filter((e) => e.id !== entry.id), entry],
      }));
      return;
    }
    assertOnline();
    await setDoc(doc(db!, `${root}/events/${entry.id}`), {
      ...entry,
      coupleId: env.VITE_COUPLE_ID,
      serverUpdatedAt: serverTimestamp(),
    });
  };
  const removeEvent = async (id: string) => {
    const existing = data.events.find((e) => e.id === id);
    if (
      !existing ||
      (existing.eventType !== "shared" && existing.ownerId !== me.id)
    )
      throw new Error("내 일정만 삭제할 수 있어요.");
    if (demo) {
      setLocal((old) => ({
        ...old,
        events: old.events.filter((e) => e.id !== id),
      }));
      return;
    }
    assertOnline();
    await deleteDoc(doc(db!, `${root}/events/${id}`));
  };
  const exportData = async () => {
    let diaries = data.diaries,
      events = data.events;
    if (!demo) {
      assertOnline();
      [diaries, events] = (await Promise.all(
        ["diaries", "events"].map(async (kind) =>
          (await getDocs(collection(db!, `${root}/${kind}`))).docs.map((d) => ({
            ...d.data(),
            id: d.id,
          })),
        ),
      )) as [Diary[], CalendarEvent[]];
    }
    const blob = new Blob(
      [
        JSON.stringify(
          {
            app: "HAZEL",
            version: 1,
            exportedAt: new Date().toISOString(),
            mode: demo ? "demo" : "live",
            people: data.people,
            diaries,
            events,
          },
          null,
          2,
        ),
      ],
      { type: "application/json" },
    );
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `hazel-${DateTime.now().toISODate()}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  return (
    <Context.Provider
      value={{
        data,
        me,
        partner,
        demo,
        user,
        authReady,
        error,
        setError,
        login: async (email, password) => {
          await signInWithEmailAndPassword(auth!, email, password);
          setDemo(false);
        },
        logout: async () => {
          if (auth) await signOut(auth);
          sessionStorage.clear();
          Object.keys(localStorage)
            .filter((k) => k.startsWith("hazel-draft:"))
            .forEach((k) => localStorage.removeItem(k));
          setRemote({ ...defaults, people: [], diaries: [], events: [] });
          setDemo(false);
        },
        enterDemo: () => setDemo(true),
        updatePerson,
        setPreferences: (p) =>
          setLocal((old) => ({
            ...old,
            preferences: { ...old.preferences, ...p },
          })),
        saveDiary,
        removeDiary,
        saveEvent,
        removeEvent,
        setScope: (tab, month) =>
          setScopeState((old) =>
            old.tab === tab && old.month === month ? old : { tab, month },
          ),
        exportData,
      }}
    >
      {children}
    </Context.Provider>
  );
}
export function useStore() {
  return useContext(Context)!;
}
