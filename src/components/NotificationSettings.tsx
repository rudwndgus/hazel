import { useEffect, useState } from "react";
import { Bell } from "lucide-react";
import {
  notificationSupport,
  type NotificationState,
} from "../lib/notifications";
import type { useStore } from "../lib/store";
import { userMessage } from "../lib/labels";
export function NotificationSettings({
  store,
}: {
  store: ReturnType<typeof useStore>;
}) {
  const [state, setState] = useState<NotificationState>(notificationSupport);
  const [busy, setBusy] = useState(false),
    [message, setMessage] = useState("");
  useEffect(() => {
    let active = true;
    const refresh = () => {
      if (!document.hidden)
        store
          .notificationState()
          .then((value) => {
            if (active) setState(value);
          })
          .catch(() => {});
    };
    refresh();
    window.addEventListener("focus", refresh);
    return () => {
      active = false;
      window.removeEventListener("focus", refresh);
    };
  }, [store.user?.uid, store.coupleId]);
  async function action(fn: () => Promise<void>, done: string) {
    setBusy(true);
    setMessage("");
    try {
      await fn();
      setState(await store.notificationState());
      setMessage(done);
    } catch (error) {
      const support = notificationSupport();
      if (support !== "off") setState(support);
      setMessage(userMessage(error));
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="settings-section notification-settings">
      <h3>
        <Bell size={16} /> 알림
      </h3>
      <p>
        상대방이 상태나 통화 가능 여부를 바꾸거나 사진이나 일정을 추가하면
        알려드려요.
      </p>
      {state === "install" ? (
        <p className="muted">
          iPhone·iPad에서는 Safari의 공유 메뉴 → ‘홈 화면에 추가’를
          선택해주세요. 추가한 헤이즐을 열고 알림 받기를 켜면 돼요. iOS 16.4
          이상에서 사용할 수 있어요.
        </p>
      ) : state === "unsupported" ? (
        <p className="muted">
          이 브라우저는 알림을 지원하지 않아요. Safari나 Chrome에서 열어주세요.
        </p>
      ) : state === "blocked" ? (
        <p className="muted">
          알림이 차단돼 있어요. 기기나 브라우저 설정에서 헤이즐의 알림을
          허용해주세요.
        </p>
      ) : (
        <>
          <button
            className="full-button"
            disabled={busy}
            onClick={() =>
              action(
                state === "on"
                  ? store.disableNotifications
                  : store.enableNotifications,
                state === "on"
                  ? "이 기기의 알림을 껐어요."
                  : "이 기기로 알림을 받을 수 있어요.",
              )
            }
          >
            {busy
              ? "연결 중…"
              : state === "on"
                ? "이 기기 알림 끄기"
                : "알림 받기"}
          </button>
          {state === "on" && (
            <button
              className="full-button"
              disabled={busy}
              onClick={() =>
                action(
                  store.testNotification,
                  "확인 알림을 보냈어요. 알림이 안 보이면 집중 모드와 기기 알림 설정을 확인해주세요.",
                )
              }
            >
              확인 알림 보내기
            </button>
          )}
        </>
      )}
      {message && (
        <p role="status" className="muted">
          {message}
        </p>
      )}
    </section>
  );
}
