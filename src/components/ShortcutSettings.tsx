import { useState } from "react";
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
  const url =
    (import.meta.env.VITE_API_URL || "").replace(/\/$/, "") + "/v1/activity";
  async function copy(value: string) {
    try {
      await navigator.clipboard.writeText(value);
      setMessage("복사했어요.");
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
            setMessage("");
          }
        }}
      >
        <summary>아이폰 단축어로 상태 바꾸기</summary>
        <p>홈 화면이나 잠금 화면에서 한 번 눌러 상태를 바꿔보세요.</p>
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
        <button className="full-button" onClick={() => copy(url)}>
          주소 복사
        </button>
        <p>
          2. 헤더에 Authorization을 추가하고 값에 아래에서 복사한 연결 키를
          붙여넣으세요.
        </p>
        <p className="muted">
          키는 90일 동안 유효해요. 내 상태와 통화 가능 여부를 바꿀 수 있으니
          키나 단축어를 다른 사람에게 공유하지 마세요.
        </p>
        <button
          className="full-button"
          disabled={busy}
          onClick={() => (token ? copy("Bearer " + token) : key(true))}
        >
          {token ? "연결 키 복사" : "연결 키 만들기"}
        </button>
        <p>
          3. 요청 본문에서 JSON을 선택하고 텍스트 필드를 추가하세요. 키는
          status, 값은 {status}예요.
        </p>
        <button className="full-button" onClick={() => copy(status)}>
          상태 값 복사
        </button>
        <p>
          4. 단축어를 실행해 확인한 뒤 홈 화면이나 잠금 화면을 길게 누르고
          위젯에서 ‘단축어’를 추가해 방금 만든 단축어를 선택하세요.
        </p>
        <p className="muted">
          다른 상태도 추가하려면 단축어를 복제해 상태 값만 바꾸세요.
        </p>
        <button
          className="full-button"
          disabled={busy}
          onClick={() => key(false)}
        >
          단축어 연결 해제
        </button>
        {message && <p role="status">{message}</p>}
      </details>
    </section>
  );
}
