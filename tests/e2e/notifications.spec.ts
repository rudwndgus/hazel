import { test, expect } from "@playwright/test";
test.skip(
  !!process.env.HAZEL_TEST_URL,
  "Development-only notification UI harness.",
);
test("notification settings enables, sends confirmation and turns off", async ({
  page,
  context,
}) => {
  await context.grantPermissions(["notifications"]);
  // This isolated UI harness controls consent independently of the Windows headless notification service.
  await page.addInitScript(() =>
    Object.defineProperty(Notification, "permission", { get: () => "granted" }),
  );
  await page.goto("/hazel/tests/fixtures/notifications.html");
  await page.getByRole("button", { name: "알림 받기", exact: true }).click();
  await expect(
    page.getByRole("button", { name: "이 기기 알림 끄기" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "확인 알림 보내기" }).click();
  await expect(page.getByRole("status")).toContainText("확인 알림을 보냈어요");
  await page.getByRole("button", { name: "이 기기 알림 끄기" }).click();
  await expect(
    page.getByRole("button", { name: "알림 받기", exact: true }),
  ).toBeVisible();
});
test("iPhone browser explains Home Screen installation before consent", async ({
  browser,
}) => {
  const context = await browser.newContext({
    userAgent:
      "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Version/18.0 Mobile/15E148 Safari/604.1",
  });
  const page = await context.newPage();
  await page.goto(
    "http://127.0.0.1:5173/hazel/tests/fixtures/notifications.html",
  );
  await expect(page.getByText(/홈 화면에 추가/)).toBeVisible();
  await expect(
    page.getByRole("button", { name: "알림 받기", exact: true }),
  ).toHaveCount(0);
  await context.close();
});
