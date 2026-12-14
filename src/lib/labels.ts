const cityNames: Record<string, string> = {
  "New York": "뉴욕",
  Seoul: "서울",
  "Los Angeles": "로스앤젤레스",
  Busan: "부산",
};
export const cityName = (name: string) => cityNames[name] || name;

export function authMessage(
  error: unknown,
  action: "login" | "register" | "reset" = "login",
): string {
  const code =
    typeof error === "object" && error !== null && "code" in error
      ? String(error.code)
      : "";
  if (code === "auth/network-request-failed")
    return "인터넷 연결을 확인한 뒤 다시 시도해주세요.";
  if (code === "auth/too-many-requests")
    return "요청이 여러 번 반복됐어요. 잠시 후 다시 시도해주세요.";
  if (code === "auth/email-already-in-use")
    return "이미 가입한 이메일이에요. 로그인해주세요.";
  if (code === "auth/invalid-email") return "이메일 주소를 다시 확인해주세요.";
  if (
    [
      "auth/invalid-credential",
      "auth/wrong-password",
      "auth/user-not-found",
      "auth/missing-password",
    ].includes(code)
  )
    return "이메일 또는 비밀번호가 맞지 않아요. 다시 확인해주세요.";
  if (
    ["auth/weak-password", "auth/password-does-not-meet-requirements"].includes(
      code,
    )
  )
    return "비밀번호 조건을 확인해주세요. 8자 이상으로 입력해주세요.";
  if (["auth/user-token-expired", "auth/invalid-user-token"].includes(code))
    return "로그인 시간이 만료됐어요. 다시 로그인해주세요.";
  if (code === "auth/user-disabled")
    return "이 계정은 현재 로그인할 수 없어요. 관리자에게 문의해주세요.";
  if (
    [
      "auth/operation-not-allowed",
      "auth/invalid-api-key",
      "auth/app-not-authorized",
      "auth/unauthorized-domain",
      "auth/configuration-not-found",
    ].includes(code)
  )
    return "지금은 로그인 서비스에 연결할 수 없어요. 잠시 후 다시 시도해주세요.";
  if (code === "auth/web-storage-unsupported")
    return "브라우저의 저장 공간을 사용할 수 없어요. 쿠키와 사이트 저장 설정을 확인해주세요.";
  if (error instanceof Error && /^[가-힣]/.test(error.message))
    return error.message;
  return action === "register"
    ? "계정을 만들지 못했어요. 잠시 후 다시 시도해주세요."
    : action === "reset"
      ? "메일을 보내지 못했어요. 잠시 후 다시 시도해주세요."
      : "로그인하지 못했어요. 잠시 후 다시 시도해주세요.";
}

/** Keep service and network errors readable without showing SDK details. */
export function userMessage(error: unknown): string {
  const code =
    typeof error === "object" && error !== null && "code" in error
      ? String(error.code)
      : "";
  if (code.includes("permission-denied"))
    return "이 기록에 접근할 수 없어요. 로그인한 계정을 확인해주세요.";
  if (code.includes("unavailable") || code.includes("network"))
    return "인터넷 연결을 확인한 뒤 다시 시도해주세요.";
  if (code.includes("resource-exhausted"))
    return "지금은 저장이 어려워요. 잠시 후 다시 시도해주세요.";
  if (code.startsWith("auth/")) return authMessage(error);
  if (code.includes("unauthenticated")) return "다시 로그인해주세요.";
  if (error instanceof Error && /^[가-힣]/.test(error.message))
    return error.message;
  return "잠시 문제가 생겼어요. 다시 시도해주세요.";
}
