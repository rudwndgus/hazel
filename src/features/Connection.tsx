import { useState } from "react";
import { Leaf, Mail, Link } from "lucide-react";
import { useStore } from "../lib/store";
import { userMessage } from "../lib/labels";
export function Connection() {
  const store = useStore();
  const [name, setName] = useState("");
  const [city, setCity] = useState<"New York" | "Seoul">("Seoul");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  async function action(fn: () => Promise<void>, done = "") {
    setBusy(true);
    setMessage("");
    try {
      await fn();
      setMessage(done);
    } catch (e) {
      setMessage(userMessage(e));
    } finally {
      setBusy(false);
    }
  }
  const verified = !!store.user?.emailVerified;
  return (
    <div className="login-page connection-page">
      <Leaf size={32} />
      <h1>HAZEL</h1>
      {!verified ? (
        <>
          <Mail />
          <h2>이메일 인증</h2>
          <p>{store.user?.email}</p>
          <p>인증 메일의 링크를 연 다음 아래 버튼을 눌러주세요.</p>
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
          <Link />
          <h2>둘의 공간 연결</h2>
          <form
            className="editor"
            onSubmit={(e) => {
              e.preventDefault();
              action(() => store.join(name, city));
            }}
          >
            <label>
              이름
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
              도시와 시간대는 설정에서 바꿀 수 있어요.
            </small>
            <button className="primary" disabled={busy}>
              연결하기
            </button>
          </form>
        </>
      ) : (
        <>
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
      {message && <p role="status">{message}</p>}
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
