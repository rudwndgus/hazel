import { test, expect } from "@playwright/test";
test.skip(
  !!process.env.HAZEL_TEST_URL,
  "The isolated onboarding harness is development-only.",
);
const fixture = "/hazel/tests/fixtures/connection.html";

test("waiting room disconnect can be cancelled and then returns to space choices", async ({
  page,
}) => {
  await page.goto(fixture + "?expired=1");
  await page.getByRole("button", { name: "연결 끊기", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "연결을 끊을까요?" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "취소", exact: true }).click();
  await expect(page.getByText("초대 코드가 만료됐어요.")).toBeVisible();
  await page.getByRole("button", { name: "연결 끊기", exact: true }).click();
  await page.getByRole("button", { name: "연결 끊기", exact: true }).click();
  await expect(
    page.getByRole("button", { name: "우리의 공간 만들기", exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "초대받았어요", exact: true }),
  ).toBeVisible();
});
test("creates a space and offers code and link sharing", async ({
  page,
  context,
}) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.goto(fixture);
  await expect(
    page.getByRole("button", { name: "우리의 공간 만들기", exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "초대받았어요", exact: true }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "우리의 공간 만들기", exact: true })
    .click();
  await page.getByLabel("내 이름", { exact: true }).fill("나");
  await page.getByRole("button", { name: "공간 만들고 초대하기" }).click();
  await expect(
    page.getByText("ABCDE-FGHJK-LMNPQ-RSTUV", { exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: "코드 복사", exact: true }).click();
  await expect(page.getByRole("status")).toHaveText("초대 코드를 복사했어요.");
  await page.getByRole("button", { name: "링크 복사", exact: true }).click();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toContain(
    "/hazel/#/invite/ABCDEFGHJKLMNPQRSTUV",
  );
  await page.screenshot({ path: "docs/screenshots/invitation-mobile.png" });
});
test("takes an invite link through login verification and acceptance", async ({
  page,
}) => {
  await page.goto(fixture + "?verify=1#/invite/ABCDEFGHJKLMNPQRSTUV");
  await expect(
    page.getByRole("heading", { name: "이메일을 확인해주세요" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "인증 완료했어요" }).click();
  await expect(page.getByLabel("초대 코드", { exact: true })).toHaveValue(
    "ABCDEFGHJKLMNPQRSTUV",
  );
  await page.getByLabel("내 이름", { exact: true }).fill("너");
  await page.getByRole("button", { name: "초대 수락하기" }).click();
  await expect(page.getByRole("heading", { name: "연결 완료" })).toBeVisible();
});
test("expires a code and lets its owner issue a replacement", async ({
  page,
}) => {
  await page.goto(fixture + "?expired=1");
  await expect(page.getByText("초대 코드가 만료됐어요.")).toBeVisible();
  await expect(
    page.getByRole("button", { name: "코드 복사", exact: true }),
  ).toBeDisabled();
  await page.getByRole("button", { name: "새 초대 코드 만들기" }).click();
  await expect(
    page.getByRole("button", { name: "코드 복사", exact: true }),
  ).toBeEnabled();
});
