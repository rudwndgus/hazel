import { lazy, Suspense, useEffect, useState } from "react";
import {
  Route,
  Routes,
  NavLink,
  useLocation,
  useNavigate,
  Navigate,
} from "react-router-dom";
import {
  Settings as SettingsIcon,
  Star,
  PanelsTopLeft,
  CalendarDays,
  Leaf,
  X,
  WifiOff,
} from "lucide-react";
import { Store, useStore, liveConfigured } from "./lib/store";
import { Window } from "./features/Window";
import { Calendar } from "./features/Calendar";
import { Settings } from "./features/Settings";
import { Connection } from "./features/Connection";
import { authMessage } from "./lib/labels";
const Sky = lazy(() => import("./features/sky/SkyPage"));
export function App() {
  return (
    <Store>
      <Shell />
    </Store>
  );
}
function Shell() {
  const store = useStore();
  const { pathname } = useLocation();
  const navigate = useNavigate();
  useEffect(() => {
    if (store.connection === "linked" && pathname.startsWith("/invite/"))
      navigate("/", { replace: true });
  }, [store.connection, pathname, navigate]);
  useEffect(() => {
    document.querySelector(".app-shell > main")?.scrollTo(0, 0);
  }, [pathname]);
  const [settings, setSettings] = useState(false);
  const [online, setOnline] = useState(navigator.onLine);
  const [reduced, setReduced] = useState(
    matchMedia("(prefers-reduced-motion: reduce)").matches,
  );
  useEffect(() => {
    const update = () => setOnline(navigator.onLine);
    window.addEventListener("online", update);
    window.addEventListener("offline", update);
    const media = matchMedia("(prefers-reduced-motion: reduce)");
    const handler = () => setReduced(media.matches);
    media.addEventListener("change", handler);
    return () => {
      window.removeEventListener("online", update);
      window.removeEventListener("offline", update);
      media.removeEventListener("change", handler);
    };
  }, []);
  useEffect(() => {
    document.documentElement.dataset.motion =
      store.data.preferences.motion && !reduced ? "on" : "off";
  }, [store.data.preferences.motion, reduced]);
  if (!store.authReady)
    return (
      <div className="loading">
        <Leaf />
        <strong>HAZEL</strong>
        <p>헤이즐을 여는 중…</p>
      </div>
    );
  if (!store.demo && !store.user) return <Login />;
  if (
    !store.demo &&
    (!store.user?.emailVerified ||
      store.connection !== "linked" ||
      !store.data.people.some((p) => p.id === store.user?.uid))
  )
    return <Connection />;
  return (
    <>
      <aside className="desktop-note">
        <Leaf size={24} />
        <strong>HAZEL</strong>
        <span>헤이즐</span>
      </aside>
      <div className="app-shell">
        <header className="app-header">
          <a href="#/" aria-label="HAZEL 창문 홈" className="brand">
            <Leaf size={20} />
            <span>HAZEL</span>
            <small>헤이즐</small>
          </a>
          <div className="header-right">
            <button
              aria-label="설정"
              className="icon-button"
              onClick={() => setSettings(true)}
            >
              <SettingsIcon size={19} />
            </button>
          </div>
        </header>
        {!online && (
          <div className="offline-banner">
            <WifiOff size={14} />
            인터넷이 끊겼어요. 저장된 내용을 보여드려요.
          </div>
        )}
        {store.error && (
          <div role="alert" className="error-banner">
            {store.error}
            <button aria-label="오류 닫기" onClick={() => store.setError("")}>
              <X size={15} />
            </button>
          </div>
        )}
        <main>
          <Routes>
            <Route
              path="/sky"
              element={
                <Suspense fallback={<p role="status">하늘을 여는 중…</p>}>
                  <Sky key={store.coupleId + ":" + store.me.id} />
                </Suspense>
              }
            />
            <Route path="/" element={<Window />} />
            <Route path="/calendar" element={<Calendar />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </main>
        <nav className="bottom-nav" aria-label="메인 메뉴">
          <NavLink to="/sky">
            <Star strokeWidth={1.5} />
            <span>별하늘</span>
          </NavLink>
          <NavLink end to="/">
            <PanelsTopLeft />
            <span>창문</span>
          </NavLink>
          <NavLink to="/calendar">
            <CalendarDays />
            <span>달력</span>
          </NavLink>
        </nav>
        {settings && <Settings close={() => setSettings(false)} />}
      </div>
    </>
  );
}
function Login() {
  return <LoginScreen store={useStore()} />;
}
export function LoginScreen({
  store,
  configured = liveConfigured,
}: {
  store: ReturnType<typeof useStore>;
  configured?: boolean;
}) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [register, setRegister] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  return (
    <div className="login-page">
      <img
        src={`${import.meta.env.BASE_URL}icon.svg`}
        alt=""
        width="70"
        height="70"
      />
      <h1>HAZEL</h1>
      <p>{register ? "계정 만들기" : "이메일로 로그인"}</p>
      <form
        className="editor"
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          setError("");
          try {
            await (register
              ? store.register(email, password)
              : store.login(email, password));
          } catch (error) {
            setError(authMessage(error, register ? "register" : "login"));
          } finally {
            setBusy(false);
          }
        }}
      >
        <label>
          이메일
          <input
            type="email"
            required
            autoComplete="username"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
        </label>
        <label>
          비밀번호
          <input
            type="password"
            required
            minLength={register ? 8 : undefined}
            autoComplete={register ? "new-password" : "current-password"}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </label>
        {error && (
          <p role="alert" className="error">
            {error}
          </p>
        )}
        <button disabled={busy || !configured} className="primary">
          {busy ? "연결 중…" : register ? "계정 만들기" : "로그인"}
        </button>
      </form>
      <button
        className="text-button"
        onClick={() => {
          setRegister((v) => !v);
          setError("");
        }}
      >
        {register ? "이미 계정이 있어요" : "처음이라면 계정 만들기"}
      </button>
      {!register && (
        <button
          className="text-button"
          disabled={busy}
          onClick={async () => {
            setBusy(true);
            setError("");
            setNotice("");
            try {
              await store.resetPassword(email);
              setNotice(
                "비밀번호 재설정 메일을 보냈어요. 받은메일함을 확인해주세요.",
              );
            } catch (error) {
              setError(authMessage(error, "reset"));
            } finally {
              setBusy(false);
            }
          }}
        >
          비밀번호를 잊었어요
        </button>
      )}
      {notice && <p role="status">{notice}</p>}
      {!configured && (
        <p role="status">지금은 로그인할 수 없어요. 잠시 후 다시 열어주세요.</p>
      )}
    </div>
  );
}
