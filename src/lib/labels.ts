const cityNames: Record<string, string> = {
  "New York": "뉴욕",
  Seoul: "서울",
  "Los Angeles": "로스앤젤레스",
  Busan: "부산",
};
export const cityName = (name: string) => cityNames[name] || name;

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
  if (code.includes("unauthenticated") || code.startsWith("auth/"))
    return "다시 로그인해주세요.";
  if (error instanceof Error && /^[가-힣]/.test(error.message))
    return error.message;
  return "잠시 문제가 생겼어요. 다시 시도해주세요.";
}
