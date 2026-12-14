import { test, expect } from "@playwright/test";
test.skip(!!process.env.HAZEL_TEST_URL, "Development-only auth fixtures.");
test("network failure is not reported as an incorrect password", async ({
  page,
}) => {
  await page.goto(
    "/hazel/tests/fixtures/login.html?code=auth/network-request-failed",
  );
  await page.getByLabel("이메일", { exact: true }).fill("ui@example.test");
  await page.getByLabel("비밀번호", { exact: true }).fill("test-only-password");
  await page.getByRole("button", { name: "로그인", exact: true }).click();
  await expect(page.getByRole("alert")).toContainText("인터넷 연결");
  await expect(page.getByRole("alert")).not.toContainText("비밀번호");
});
test("existing signup account offers a clear login instruction", async ({
  page,
}) => {
  await page.goto(
    "/hazel/tests/fixtures/login.html?code=auth/email-already-in-use",
  );
  await page.getByRole("button", { name: "처음이라면 계정 만들기" }).click();
  await page.getByLabel("이메일", { exact: true }).fill("ui@example.test");
  await page.getByLabel("비밀번호", { exact: true }).fill("test-only-password");
  await page.getByRole("button", { name: "계정 만들기", exact: true }).click();
  await expect(page.getByRole("alert")).toContainText("이미 가입한 이메일");
});
test("post-login space failure clearly confirms authentication", async ({
  page,
}) => {
  await page.goto("/hazel/tests/fixtures/connection.html?denied=1");
  await expect(
    page.getByRole("heading", { name: "로그인은 완료됐어요" }),
  ).toBeVisible();
  await expect(
    page.getByText("공간에 연결할 수 없어요.", { exact: true }),
  ).toBeVisible();
  await expect(page.getByLabel("비밀번호", { exact: true })).toHaveCount(0);
});
