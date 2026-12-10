import { useEffect, useState } from "react";
import { Route, Routes, NavLink } from "react-router-dom";
import {
  Settings as SettingsIcon,
  BookOpen,
  PanelsTopLeft,
  CalendarDays,
  Leaf,
  X,
  WifiOff,
} from "lucide-react";
import { Store, useStore, liveConfigured } from "./lib/store";
import { Window } from "./features/Window";
import { Diary } from "./features/Diary";
import { Calendar } from "./features/Calendar";
import { Settings } from "./features/Settings";
export function App() {
  return (
    <Store>
      <Shell />
    </Store>
  );
}
function Shell() {
  const store = useStore();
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
  if (!store.demo && !store.data.people.some((p) => p.id === store.user?.uid))
    return (
      <div className="loading">
        <Leaf />
        <strong>HAZEL</strong>
        <p>{store.error || "우리의 공간에 연결하는 중…"}</p>
        <button className="text-button" onClick={() => store.logout()}>
          로그아웃
        </button>
        <button className="text-button" onClick={store.enterDemo}>
          체험 모드 둘러보기
        </button>
      </div>
    );
  return (
    <>
      <aside className="desktop-note">
        <Leaf size={24} />
        <strong>HAZEL</strong>
        <span>헤이즐</span>
        <p>
          멀리 있어도,
          <br />
          우리는 같은 하루 안에.
        </p>
        <small>A small window into your world.</small>
      </aside>
      <div className="app-shell">
        <header className="app-header">
          <a href="#/" aria-label="HAZEL 창문 홈" className="brand">
            <Leaf size={20} />
            <span>HAZEL</span>
            <small>헤이즐</small>
          </a>
          <div className="header-right">
            {store.demo && <span className="demo-badge">체험 모드</span>}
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
            오프라인 · 마지막 확인 정보입니다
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
            <Route path="/" element={<Window />} />
            <Route path="/diary" element={<Diary />} />
            <Route path="/calendar" element={<Calendar />} />
            <Route path="*" element={<Window />} />
          </Routes>
        </main>
        <nav className="bottom-nav" aria-label="메인 메뉴">
          <NavLink to="/diary">
            <BookOpen />
            <span>일기</span>
          </NavLink>
          <NavLink
            end
            to="/"
            className={({ isActive }) =>
              isActive ? "active center-tab" : "center-tab"
            }
          >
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
      <aside className="desktop-verse">
        <span>01 / OUR LITTLE WORLD</span>
        <p>
          너의 아침과
          <br />
          나의 밤 사이에,
          <br />
          작은 창문 하나.
        </p>
        <i>서로 다른 시간, 같은 일상.</i>
      </aside>
    </>
  );
}
function Login() {
  const store = useStore();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  return (
    <div className="login-page">
      <img
        src={`${import.meta.env.BASE_URL}icon.svg`}
        alt=""
        width="70"
        height="70"
      />
      <h1>HAZEL</h1>
      <p>서로 다른 시간, 같은 일상.</p>
      <form
        className="editor"
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          setError("");
          try {
            await store.login(email, password);
          } catch {
            setError("로그인하지 못했어요. 계정 정보와 연결을 확인해주세요.");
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
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </label>
        {error && (
          <p role="alert" className="error">
            {error}
          </p>
        )}
        <button disabled={busy || !liveConfigured} className="primary">
          {busy ? "창문을 여는 중…" : "우리의 공간 열기"}
        </button>
      </form>
      <button className="text-button" onClick={store.enterDemo}>
        체험 모드 둘러보기
      </button>
    </div>
  );
}
