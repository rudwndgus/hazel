import { createRoot } from "react-dom/client";
import { NotificationSettings } from "../../src/components/NotificationSettings";
import {
  notificationSupport,
  type NotificationState,
} from "../../src/lib/notifications";
import type { useStore } from "../../src/lib/store";
import "../../src/styles.css";
let enabled = false;
const store = {
  user: { uid: "notification-ui" },
  coupleId: "notification-space",
  notificationState: async (): Promise<NotificationState> =>
    notificationSupport() === "off"
      ? enabled
        ? "on"
        : "off"
      : notificationSupport(),
  enableNotifications: async () => {
    enabled = true;
  },
  disableNotifications: async () => {
    enabled = false;
  },
  testNotification: async () => {
    if (location.search.includes("fail"))
      throw Error("알림을 보내지 못했어요.");
  },
} as unknown as ReturnType<typeof useStore>;
createRoot(document.getElementById("root")!).render(
  <div className="login-page">
    <NotificationSettings store={store} />
  </div>,
);
