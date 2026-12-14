import { describe, it, expect } from "vitest";
import { authMessage, cityName, userMessage } from "../src/lib/labels";
describe("customer-facing errors", () => {
  it("distinguishes network and rate limits from incorrect credentials", () => {
    expect(authMessage({ code: "auth/network-request-failed" })).toContain(
      "인터넷 연결",
    );
    expect(authMessage({ code: "auth/too-many-requests" })).toContain(
      "잠시 후",
    );
    expect(authMessage({ code: "auth/invalid-credential" })).toContain(
      "비밀번호가 맞지",
    );
  });
  it("explains an existing account during signup", () => {
    expect(
      authMessage({ code: "auth/email-already-in-use" }, "register"),
    ).toContain("이미 가입한 이메일");
  });
  it("hides provider configuration details without blaming the password", () => {
    const result = authMessage({
      code: "auth/invalid-api-key",
      message: "Firebase internal details",
    });
    expect(result).toContain("로그인 서비스");
    expect(result).not.toMatch(/Firebase|비밀번호/);
  });
  it("explains lost access without leaking Firebase details", () =>
    expect(
      userMessage({
        code: "permission-denied",
        message: "FirebaseError: missing permissions /projects/private-path",
      }),
    ).toBe("이 기록에 접근할 수 없어요. 로그인한 계정을 확인해주세요."));
  it("makes network failures actionable", () =>
    expect(userMessage({ code: "unavailable" })).toContain("인터넷 연결"));
  it("preserves a form validation message", () =>
    expect(userMessage(new Error("이름을 입력해주세요."))).toBe(
      "이름을 입력해주세요.",
    ));
  it("replaces unknown SDK and network messages", () =>
    expect(userMessage(new TypeError("Failed to fetch"))).toBe(
      "잠시 문제가 생겼어요. 다시 시도해주세요.",
    ));
  it("shows Korean city names and preserves custom cities", () => {
    expect(cityName("New York")).toBe("뉴욕");
    expect(cityName("Seoul")).toBe("서울");
    expect(cityName("Jeju")).toBe("Jeju");
  });
});
