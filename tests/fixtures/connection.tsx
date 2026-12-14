import React, { useState } from "react";
import { createRoot } from "react-dom/client";
import { HashRouter } from "react-router-dom";
import { ConnectionScreen } from "../../src/features/Connection";
import { useStore, defaults } from "../../src/lib/store";
import "../../src/styles.css";
// Isolated UI harness. Vite builds only index.html, so this entry is never deployed.
function Harness() {
  const query = new URLSearchParams(location.search);
  const [verified, setVerified] = useState(query.get("verify") !== "1"),
    [connection, setConnection] = useState(
      query.get("denied") === "1"
        ? "denied"
        : query.get("expired") === "1"
          ? "waiting"
          : "unlinked",
    ),
    [invite, setInvite] = useState<{ code: string; expiresAt: string } | null>(
      query.get("expired") === "1"
        ? {
            code: "ABCDE-FGHJK-LMNPQ-RSTUV",
            expiresAt: new Date(Date.now() - 1000).toISOString(),
          }
        : null,
    ),
    [signedOut, setSignedOut] = useState(false);
  const issue = () =>
    setInvite({
      code: "ABCDE-FGHJK-LMNPQ-RSTUV",
      expiresAt: new Date(Date.now() + 86400000).toISOString(),
    });
  const store = {
    user: {
      uid: "ui-fixture",
      email: "ui@example.test",
      emailVerified: verified,
    },
    me: defaults.people[0],
    data: defaults,
    connection,
    invite,
    error: query.get("denied") === "1" ? "공간에 연결할 수 없어요." : "",
    createSpace: async () => {
      issue();
      setConnection("waiting");
    },
    regenerateInvite: async () => issue(),
    disconnectSpace: async () => {
      setInvite(null);
      setConnection("unlinked");
    },
    acceptInvite: async () => setConnection("linked"),
    verifyEmail: async () => {},
    refreshIdentity: async () => setVerified(true),
    logout: async () => setSignedOut(true),
  } as unknown as ReturnType<typeof useStore>;
  if (signedOut) return <h1>로그인</h1>;
  if (connection === "linked") return <h1>연결 완료</h1>;
  return <ConnectionScreen store={store} />;
}
createRoot(document.getElementById("root")!).render(
  <HashRouter>
    <Harness />
  </HashRouter>,
);
