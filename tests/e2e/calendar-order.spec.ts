import { test, expect } from "@playwright/test";

test("calendar puts all-day and timed events before linked and standalone journals", async ({
  page,
}) => {
  await page.goto("./#/calendar");
  const dialog = page.getByRole("dialog");
  const button = (name: string) =>
    page.getByRole("button", { name, exact: true });
  const title = dialog.getByLabel("제목", { exact: true });
  for (const [name, time] of [
    ["저녁 산책", "19:00"],
    ["아침 운동", "07:00"],
    ["기념일", ""],
  ]) {
    await button("일정 추가").click();
    await title.fill(name);
    if (time) await dialog.getByLabel("시작", { exact: true }).fill(time);
    else await dialog.getByLabel("종일 일정").check();
    await button("일정 저장").click();
    await expect(dialog).toHaveCount(0);
  }
  await button("기록").click();
  await title.fill("하루 한 줄");
  await button("기록 저장").click();
  for (const name of ["저녁 산책", "아침 운동"]) {
    await page
      .locator(".event-item")
      .filter({ hasText: name })
      .getByRole("button", { name: "이날의 기록 남기기" })
      .click();
    await title.fill(name + " 후기");
    await button("기록 저장").click();
  }
  await expect(page.locator(".event-item h3, .memory-title")).toHaveText([
    "기념일",
    "아침 운동",
    "저녁 산책",
    "아침 운동 후기",
    "저녁 산책 후기",
    "하루 한 줄",
  ]);
  const selected = page.locator('.calendar-grid button[aria-pressed="true"]');
  await expect(selected).toHaveAccessibleName(
    /일정 3개, 연결된 일기 2개, 일기 1개/,
  );
  await expect(selected.locator(".day-marks > *")).toHaveCount(3);
  await page
    .locator(".paper-calendar")
    .screenshot({ path: "docs/screenshots/calendar-markers.png" });
  await page.setViewportSize({ width: 320, height: 640 });
  expect(
    await selected.evaluate((el) => el.scrollWidth <= el.clientWidth),
  ).toBe(true);
  await page.locator(".calendar-grid button").first().click();
  await button("오늘로").click();
  await expect(selected.locator(".day-marks > *")).toHaveCount(3);
});

test("every status has its emoji alongside the Korean label", async ({
  page,
}) => {
  await page.goto("./");
  await page.getByRole("button", { name: "내 상태 바꾸기" }).click();
  await expect(page.locator(".activity-grid button > span")).toHaveText([
    "🏠",
    "🍽️",
    "💻",
    "💤",
    "🛋️",
    "🎮",
    "🏋️",
    "📚",
    "🛍️",
    "🚗",
    "🤍",
  ]);
  await page.getByRole("button", { name: "네 생각 중", exact: true }).click();
  await expect(page.locator(".activity-symbol")).toHaveText("🤍");
});
