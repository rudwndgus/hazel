import { test, expect } from "@playwright/test";

test("window keeps a gap between call controls and the navigation across usable heights", async ({
  page,
}) => {
  await page.goto("./");
  for (const [width, height, inset] of [
    [320, 568, 0],
    [375, 812, 34],
    [390, 844, 34],
    [430, 932, 0],
  ]) {
    await page.setViewportSize({ width, height });
    await page
      .locator(".app-header")
      .evaluate((el, n) => (el.style.paddingTop = n + "px"), inset ? 47 : 0);
    await page
      .locator(".bottom-nav")
      .evaluate((el, n) => (el.style.paddingBottom = n + "px"), inset);
    await page
      .locator("main")
      .evaluate((el) => (el.scrollTop = el.scrollHeight));
    const toggle = await page.locator(".my-call").boundingBox();
    const nav = await page.getByRole("navigation").boundingBox();
    expect(nav!.y - toggle!.y - toggle!.height).toBeGreaterThanOrEqual(20);
    expect(nav!.height - inset).toBeLessThan(70);
    expect(
      await page
        .locator("main")
        .evaluate((el) => el.scrollWidth <= el.clientWidth),
    ).toBe(true);
  }
});
test("event presets cross midnight, preserve a manual end, and save optional fields", async ({
  page,
}) => {
  await page.goto("./#/calendar");
  await page.getByRole("button", { name: "일정 추가", exact: true }).click();
  const editor = page.getByRole("dialog");
  const field = (name: string) => editor.getByLabel(name, { exact: true });
  await field("제목").fill("늦은 저녁");
  await editor.getByRole("button", { name: "나의 일정" }).click();
  const date = await field("시작 날짜").inputValue();
  const next = new Date(Date.parse(date) + 86400000).toISOString().slice(0, 10);
  await field("시작").fill("23:30");
  await expect(field("종료")).toHaveValue("00:30");
  await expect(field("종료 날짜")).toHaveValue(next);
  await field("종일 일정").check();
  await expect(field("종료 날짜")).toHaveValue(date);
  await field("종일 일정").uncheck();
  await editor.getByRole("button", { name: "2시간", exact: true }).click();
  await expect(field("종료")).toHaveValue("01:30");
  await field("종료").fill("01:45");
  await field("시작").fill("23:45");
  await expect(field("종료")).toHaveValue("01:45");
  await editor.locator("summary").filter({ hasText: "일정 알림" }).click();
  await editor.getByRole("button", { name: "10분 전" }).click();
  await editor.locator("summary").filter({ hasText: "추가 내용" }).click();
  await field("추가 내용").fill("테라스");
  await editor.getByRole("button", { name: "일정 저장" }).click();
  await expect(
    page.locator("article.event-item").filter({ hasText: "늦은 저녁" }),
  ).toContainText("테라스");
});
