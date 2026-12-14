import { useEffect, useState } from "react";
import { useLocation } from "react-router-dom";
import {
  Leaf,
  Mail,
  Plus,
  Link,
  Copy,
  Share2,
  ChevronLeft,
} from "lucide-react";
import { useStore } from "../lib/store";
import { userMessage } from "../lib/labels";
import {
  inviteFromLocation,
  inviteFromInput,
  invitationUrl,
} from "../lib/invitations";
import { formatMoment } from "../lib/time";
import { DisconnectSpace } from "../components/DisconnectSpace";
export function Connection() {
  return <ConnectionScreen store={useStore()} />;
}
export function ConnectionScreen({
  store,
}: {
  store: ReturnType<typeof useStore>;
}) {
  const location = useLocation();
  const incoming = inviteFromLocation(location.pathname);
  const [view, setView] = useState<"choose" | "create" | "join">(
    incoming ? "join" : "choose",
  );
  const [code, setCode] = useState(incoming);
  const [name, setName] = useState("");
  const [city, setCity] = useState<"New York" | "Seoul">("Seoul");
  const [busy, setBusy] = useState(false),
    [message, setMessage] = useState(""),
    [now, setNow] = useState(Date.now());
  useEffect(() => {
    if (incoming) {
      setCode(incoming);
      setView("join");
    }
  }, [incoming]);
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 30000);
    return () => clearInterval(timer);
  }, []);
  const expired = !!store.invite && Date.parse(store.invite.expiresAt) <= now;
  async function action(fn: () => Promise<void>, done = "") {
    setBusy(true);
    setMessage("");
    try {
      await fn();
      setMessage(done);
    } catch (error) {
      setMessage(userMessage(error));
    } finally {
      setBusy(false);
    }
  }
  async function copy(text: string, done: string) {
    await action(() => navigator.clipboard.writeText(text), done);
  }
  const verified = !!store.user?.emailVerified;
  return (
    <div className="login-page connection-page">
      <Leaf size={28} />
      <h1>HAZEL</h1>
      {!verified ? (
        <>
          <Mail />
          <h2>이메일을 확인해주세요</h2>
          <p>{store.user?.email}</p>
          <p>인증 메일의 링크를 열고 돌아와주세요.</p>
          <button
            className="primary"
            disabled={busy}
            onClick={() => action(store.refreshIdentity)}
          >
            인증 완료했어요
          </button>
          <button
            className="text-button"
            disabled={busy}
            onClick={() => action(store.verifyEmail, "인증 메일을 보냈어요.")}
          >
            인증 메일 다시 보내기
          </button>
        </>
      ) : store.connection === "unlinked" ? (
        <>
          {view === "choose" ? (
            <>
              <h2>어떻게 시작할까요?</h2>
              <p>
                한 명이 공간을 만들고,
                <br />
                다른 한 명은 초대를 받아주세요.
              </p>
              <div className="connection-options">
                <button className="primary" onClick={() => setView("create")}>
                  <Plus size={18} />
                  우리의 공간 만들기
                </button>
                <button className="full-button" onClick={() => setView("join")}>
                  <Link size={18} />
                  초대받았어요
                </button>
              </div>
            </>
          ) : (
            <>
              <button
                className="connection-back"
                onClick={() => {
                  setView("choose");
                  setMessage("");
                }}
              >
                <ChevronLeft size={16} />
                뒤로
              </button>
              <h2>
                {view === "create" ? "우리의 공간 만들기" : "초대받았어요"}
              </h2>
              <form
                className="editor"
                onSubmit={(e) => {
                  e.preventDefault();
                  action(() =>
                    view === "create"
                      ? store.createSpace(name, city)
                      : store.acceptInvite(inviteFromInput(code), name, city),
                  );
                }}
              >
                {view === "join" && (
                  <label>
                    초대 코드
                    <input
                      required
                      autoCapitalize="characters"
                      autoComplete="off"
                      spellCheck={false}
                      maxLength={2000}
                      placeholder="초대 코드나 링크를 붙여넣어주세요"
                      value={code}
                      onChange={(e) => setCode(e.target.value)}
                    />
                  </label>
                )}
                <label>
                  내 이름
                  <input
                    required
                    maxLength={30}
                    autoComplete="nickname"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                  />
                </label>
                <label>
                  내 도시
                  <select
                    value={city}
                    onChange={(e) => setCity(e.target.value as typeof city)}
                  >
                    <option value="Seoul">서울</option>
                    <option value="New York">뉴욕</option>
                  </select>
                </label>
                <small className="muted">
                  이름과 도시는 나중에 바꿀 수 있어요.
                </small>
                <button className="primary" disabled={busy}>
                  {busy
                    ? "연결 중…"
                    : view === "create"
                      ? "공간 만들고 초대하기"
                      : "초대 수락하기"}
                </button>
              </form>
            </>
          )}
        </>
      ) : store.connection === "waiting" ? (
        <>
          <h2>상대방을 초대해요</h2>
          <p>
            초대 코드나 링크를 보내주세요.
            <br />
            상대방이 수락하면 함께 시작할 수 있어요.
          </p>
          {store.invite ? (
            <div className="invitation-panel">
              <span className="muted">우리의 초대 코드</span>
              <code>{store.invite.code}</code>
              <p>
                {expired
                  ? "초대 코드가 만료됐어요."
                  : `${formatMoment(store.invite.expiresAt, store.me.timezone)}까지 · 한 번만 사용`}
              </p>
              <div className="invite-actions">
                <button
                  className="full-button"
                  disabled={busy || expired}
                  onClick={() =>
                    copy(store.invite!.code, "초대 코드를 복사했어요.")
                  }
                >
                  <Copy size={16} />
                  코드 복사
                </button>
                <button
                  className="full-button"
                  disabled={busy || expired}
                  onClick={() =>
                    copy(
                      invitationUrl(store.invite!.code),
                      "초대 링크를 복사했어요.",
                    )
                  }
                >
                  <Link size={16} />
                  링크 복사
                </button>
              </div>
              <button
                className="primary"
                disabled={busy || expired}
                onClick={async () => {
                  const url = invitationUrl(store.invite!.code);
                  if (navigator.share) {
                    try {
                      await navigator.share({
                        title: "HAZEL 초대",
                        text: "우리의 공간에 초대할게!",
                        url,
                      });
                    } catch (error) {
                      if ((error as Error).name !== "AbortError")
                        setMessage(
                          "공유하지 못했어요. 링크를 복사해서 보내주세요.",
                        );
                    }
                  } else await copy(url, "초대 링크를 복사했어요.");
                }}
              >
                <Share2 size={16} />
                초대 링크 공유
              </button>
            </div>
          ) : null}
          <button
            className="text-button"
            disabled={busy}
            onClick={() => action(store.regenerateInvite)}
          >
            {busy
              ? "만드는 중…"
              : store.invite
                ? "새 초대 코드 만들기"
                : "초대 코드 만들기"}
          </button>
          <small className="muted">
            새 코드를 만들면 이전 코드는 사용할 수 없어요.
          </small>
        </>
      ) : (
        <>
          {store.connection === "denied" && <h2>로그인은 완료됐어요</h2>}
          <p>{store.connection === "denied" ? store.error : "연결 확인 중…"}</p>
          {store.connection === "denied" && (
            <button
              className="primary"
              disabled={busy}
              onClick={() => action(store.refreshIdentity)}
            >
              다시 확인
            </button>
          )}
        </>
      )}
      {verified && store.connection === "waiting" && (
        <DisconnectSpace
          store={store}
          done={() => {
            setView("choose");
            setCode("");
          }}
        />
      )}
      {message && (
        <p role="status" className="connection-message">
          {message}
        </p>
      )}
      <button
        className="text-button"
        disabled={busy}
        onClick={() => action(store.logout)}
      >
        로그아웃
      </button>
    </div>
  );
}
