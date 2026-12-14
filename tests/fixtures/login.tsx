import { createRoot } from "react-dom/client";
import { LoginScreen } from "../../src/App";
import type { useStore } from "../../src/lib/store";
import "../../src/styles.css";
// Development-only UI harness; never submits credentials to Firebase.
const reject = async () => {
  throw {
    code:
      new URLSearchParams(location.search).get("code") ||
      "auth/invalid-credential",
  };
};
const store = {
  login: reject,
  register: reject,
  resetPassword: reject,
} as unknown as ReturnType<typeof useStore>;
createRoot(document.getElementById("root")!).render(
  <LoginScreen store={store} configured />,
);
