import { test, expect } from "@playwright/test";
test("keeps records in the calendar, links a review and keeps it when the event is deleted", async ({
  page,
}) => {
  await page.goto("./#/calendar");
  await page.getByRole("button", { name: "일정 추가", exact: true }).click();
  await page.getByLabel("제목", { exact: true }).fill("영상통화 데이트");
  await page.getByLabel("종일 일정", { exact: true }).check();
  await page.getByRole("button", { name: "일정 저장" }).click();
  const event = page
    .locator("article.event-item")
    .filter({ hasText: "영상통화 데이트" });
  await event
    .getByRole("combobox", { name: "일정 상태" })
    .selectOption("completed");
  await expect(event.getByRole("combobox", { name: "일정 상태" })).toHaveValue(
    "completed",
  );
  await event.getByRole("button", { name: "이날의 기록 남기기" }).click();
  await page.getByLabel("제목", { exact: true }).fill("같이 본 영화");
  await page.getByLabel("이야기").fill("다음에도 함께 보기로 했어요.");
  await page.getByRole("button", { name: "기록 저장", exact: true }).click();
  await expect(page.locator(".linked-records")).toContainText("같이 본 영화");
  page.once("dialog", (dialog) => dialog.accept());
  await event.getByRole("button", { name: "삭제", exact: true }).click();
  await page.getByRole("button", { name: "우리의 기록", exact: true }).click();
  await page.getByRole("button", { name: "너", exact: true }).click();
  await expect(page.getByText("이달에 남긴 기록이 없어요.")).toBeVisible();
  await page.getByRole("button", { name: "나", exact: true }).click();
  await page.getByRole("button", { name: "같이 본 영화" }).click();
  await expect(page.getByRole("dialog")).toContainText(
    "다음에도 함께 보기로 했어요.",
  );
  await expect(page.getByRole("dialog")).toContainText("영상통화 데이트");
  await page.getByRole("button", { name: "닫기", exact: true }).click();
  await page
    .getByRole("navigation")
    .getByRole("link", { name: "달력", exact: true })
    .scrollIntoViewIfNeeded();
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(390);
  await page
    .locator(".calendar-page")
    .screenshot({ path: ".local/memories-mobile.png" });
});
