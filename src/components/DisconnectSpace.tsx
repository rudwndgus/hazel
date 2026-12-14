import { useState } from "react";
import { Unlink } from "lucide-react";
import type { useStore } from "../lib/store";
import { userMessage } from "../lib/labels";
export function DisconnectSpace({
  store,
  done,
}: {
  store: ReturnType<typeof useStore>;
  done?: () => void;
}) {
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  return (
    <div className="disconnect-space">
      {!confirming ? (
        <button
          className="full-button disconnect-button"
          onClick={() => setConfirming(true)}
        >
          <Unlink size={17} />
          연결 끊기
        </button>
      ) : (
        <section className="disconnect-confirm" aria-label="연결 끊기 확인">
          <h3>연결을 끊을까요?</h3>
          <p>
            두 사람 모두 이 공간에서 나가게 돼요. 새 공간을 만들거나 다시
            초대받을 수 있어요.
          </p>
          <p className="muted">
            이 공간의 기록은 다시 열 수 없어요. 필요한 기록은 먼저 백업해주세요.
          </p>
          {error && (
            <p role="alert" className="error">
              {error}
            </p>
          )}
          <div className="form-row">
            <button
              className="full-button"
              disabled={busy}
              onClick={() => {
                setConfirming(false);
                setError("");
              }}
            >
              취소
            </button>
            <button
              className="primary disconnect-button"
              disabled={busy}
              onClick={async () => {
                setBusy(true);
                setError("");
                try {
                  await store.disconnectSpace();
                  done?.();
                } catch (e) {
                  setError(userMessage(e));
                } finally {
                  setBusy(false);
                }
              }}
            >
              {busy ? "연결 끊는 중…" : "연결 끊기"}
            </button>
          </div>
        </section>
      )}
    </div>
  );
}
