import { useEffect, useState } from "react";
import { activities } from "../types";
import type { useStore } from "../lib/store";
import { memoryRequest } from "../lib/memories";

export function ShortcutSettings({
  store,
}: {
  store: ReturnType<typeof useStore>;
}) {
  const [status, setStatus] = useState("working"),
    [token, setToken] = useState(""),
    [message, setMessage] = useState(""),
    [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState<{ field: string } | null>(null);
  useEffect(() => {
    if (!copied) return;
    const timer = window.setTimeout(() => setCopied(null), 2400);
    return () => window.clearTimeout(timer);
  }, [copied]);
  const template =
    import.meta.env.VITE_SHORTCUT_ID ?? "9f7a3f7426de41ea94e1abd98471a889";
  const install =
    typeof template === "string" && /^[a-f0-9]{32}$/.test(template)
      ? "https://www.icloud.com/shortcuts/" + template
      : null;
  const url =
    (import.meta.env.VITE_API_URL || "").replace(/\/$/, "") + "/v1/activity";
  async function copy(value: string, field: string) {
    try {
      await navigator.clipboard.writeText(value);
      setCopied({ field });
      setMessage("");
    } catch {
      setMessage("복사하지 못했어요. 다시 시도해주세요.");
    }
  }
  async function key(create: boolean) {
    if (
      !confirm(
        create
          ? "새 연결 키를 만들면 이전 단축어는 멈춰요. 새로 만들까요?"
          : "이 계정의 단축어 연결을 해제할까요?",
      )
    )
      return;
    setBusy(true);
    setCopied(null);
    setMessage("");
    try {
      const response = await memoryRequest(store, "/v1/shortcuts/credentials", {
        method: create ? "POST" : "DELETE",
      });
      setToken(create ? (await response.json()).data.token : "");
      setMessage(
        create
          ? "연결 키를 만들었어요. 설정을 닫기 전에 복사해주세요."
          : "단축어 연결을 해제했어요.",
      );
    } catch (e) {
      setMessage(e instanceof Error ? e.message : "잠시 후 다시 시도해주세요.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="settings-section notification-settings">
      <details
        onToggle={(e) => {
          if (!e.currentTarget.open) {
            setToken("");
            setCopied(null);
            setMessage("");
          }
        }}
      >
        <summary>아이폰 단축어로 상태 바꾸기</summary>
        <p>두 사람 모두 각자 아이폰에서 한 번씩 연결해주세요.</p>
        {install && (
          <a
            className="primary shortcut-install"
            href={install}
            target="_blank"
            rel="noopener noreferrer"
          >
            헤이즐 단축어 추가하기 ↗
          </a>
        )}
        <p>
          <b>1. 연결 키 복사</b>
          <br />
          단축어를 추가한 뒤 헤이즐로 돌아와 내 연결 키를 만들고 복사하세요.
        </p>
        <button
          className="full-button"
          disabled={busy}
          aria-live="polite"
          onClick={() => (token ? copy("Bearer " + token, "key") : key(true))}
        >
          {copied?.field === "key"
            ? "✓ 복사됨!"
            : token
              ? "연결 키 복사"
              : "연결 키 만들기"}
        </button>
        {message && <p role="status">{message}</p>}
        <p>
          <b>2. 단축어 편집</b>
          <br />
          단축어 앱에서 ‘Hazel status 2’의 ···을 누르고 맨 아래 ‘URL 콘텐츠
          가져오기’ 옆 화살표를 펼치세요.
        </p>
        <p>
          <b>3. 헤더에 붙여넣기</b>
          <br />
          Authorization 오른쪽 ‘텍스트’ 칸에 복사한 내용을 그대로 붙여넣고
          완료를 누르세요.
        </p>
        <div className="shortcut-guide" aria-label="단축어에서 붙여넣을 위치">
          <div>
            메소드 <span>POST</span>
          </div>
          <div>
            헤더 <span>⌄</span>
          </div>
          <div>
            Authorization <strong>텍스트</strong>
          </div>
          <small>↑ 이 칸에 붙여넣기</small>
        </div>
        <p>
          단축어를 실행해 상태를 골라보세요. 상태가 바뀌면 상대방에게 알림이
          가요.
        </p>
        <p className="muted">
          키는 90일 동안 유효해요. 내 상태와 통화 가능 여부를 바꿀 수 있으니
          키가 들어 있는 단축어는 공유하지 마세요.
        </p>
        <details open={!install}>
          <summary>한 가지 상태로 바로 바꾸는 단축어 만들기</summary>
          <label>
            바로 바꿀 상태
            <select value={status} onChange={(e) => setStatus(e.target.value)}>
              {Object.entries(activities).map(([value, name]) => (
                <option key={value} value={value}>
                  {name}
                </option>
              ))}
            </select>
          </label>
          <p>
            1. 단축어 앱에서 새 단축어를 만들고 ‘URL 콘텐츠 가져오기’를
            추가하세요. 아래 주소를 붙여넣고 방법은 POST로 선택하세요.
          </p>
          <button
            className="full-button"
            aria-live="polite"
            onClick={() => copy(url, "url")}
          >
            {copied?.field === "url" ? "✓ 복사됨!" : "주소 복사"}
          </button>
          <p>
            2. 헤더에 Authorization을 추가하고 값에 위에서 복사한 연결 키를
            붙여넣으세요.
          </p>
          <p>
            3. 요청 본문에서 JSON을 선택하고 텍스트 필드를 추가하세요. 키는
            status, 값은 {status}예요.
          </p>
          <button
            className="full-button"
            aria-live="polite"
            onClick={() => copy(status, "status")}
          >
            {copied?.field === "status" ? "✓ 복사됨!" : "상태 값 복사"}
          </button>
          <p>
            4. 단축어를 실행해 확인한 뒤 홈 화면이나 잠금 화면을 길게 누르고
            위젯에서 ‘단축어’를 추가해 방금 만든 단축어를 선택하세요.
          </p>
          <p className="muted">
            다른 상태도 추가하려면 단축어를 복제해 상태 값만 바꾸세요.
          </p>
        </details>
        <p>
          기존 단축어에 새 키를 넣으려면 ‘URL 콘텐츠 가져오기’의 헤더에서
          Authorization 값을 교체하세요.
        </p>
        <button
          className="full-button"
          disabled={busy}
          onClick={() => key(false)}
        >
          단축어 연결 해제
        </button>
      </details>
    </section>
  );
}
