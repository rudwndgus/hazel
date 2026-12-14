import { test, expect } from "@playwright/test";
test.beforeEach(async ({ page }) => {
  await page.route("**/api.open-meteo.com/**", (route) =>
    route.fulfill({
      json: {
        current: { temperature_2m: 12, weather_code: 0 },
        daily: { sunrise: ["2026-12-10T07:00"], sunset: ["2026-12-10T17:00"] },
      },
    }),
  );
  await page.goto("./");
});
test("mobile room, eleven statuses, independent availability and refresh", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await expect(page.getByRole("link", { name: "HAZEL 창문 홈" })).toBeVisible();
  await expect(page.getByRole("navigation").getByRole("link")).toHaveText([
    "노트",
    "창문",
    "달력",
  ]);
  await expect(page.getByRole("img", { name: /아늑한 픽셀 방/ })).toBeVisible();
  await page.getByRole("button", { name: "내 상태 바꾸기" }).click();
  await expect(page.getByRole("dialog").getByRole("button")).toHaveCount(12);
  await page.getByRole("button", { name: "운동 중", exact: true }).click();
  await expect(page.locator("canvas.room-canvas")).toHaveAttribute(
    "data-activity",
    "exercising",
  );
  await page.getByRole("button", { name: "내 상태 바꾸기" }).click();
  await page.getByRole("button", { name: "식사 중", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "나 · 식사 중" }),
  ).toBeVisible();
  await page.reload();
  await page.getByRole("button", { name: "나의 방", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "나 · 식사 중" }),
  ).toBeVisible();
  await page.getByRole("switch").click();
  await page.getByRole("button", { name: "30분", exact: true }).click();
  await page.getByRole("button", { name: "저장" }).click();
  await expect(page.getByRole("switch")).toHaveAttribute(
    "aria-checked",
    "true",
  );
  await expect(
    page.getByRole("heading", { name: "나 · 식사 중" }),
  ).toBeVisible();
  await page.getByRole("switch").click();
  await expect(page.getByRole("switch")).toHaveAttribute(
    "aria-checked",
    "false",
  );
  expect(errors).toEqual([]);
});
test("diary CRUD, local draft and author permissions", async ({ page }) => {
  await page.getByRole("link", { name: "노트", exact: true }).click();
  await page.getByRole("button", { name: "메모 쓰기" }).click();
  await page
    .getByLabel("제목 (선택)", { exact: true })
    .fill("우리의 작은 하루");
  await page.getByLabel("내용", { exact: true }).fill("멀리서도 함께한 시간.");
  await page.getByRole("button", { name: "닫기", exact: true }).click();
  await page.getByRole("button", { name: "메모 쓰기" }).click();
  await expect(page.getByLabel("제목 (선택)", { exact: true })).toHaveValue(
    "우리의 작은 하루",
  );
  await page.getByRole("button", { name: "메모 저장" }).click();
  await page.reload();
  await page.getByRole("button", { name: /우리의 작은 하루/ }).click();
  await expect(
    page.getByRole("dialog").getByText("멀리서도 함께한 시간."),
  ).toBeVisible();
  await page.getByRole("button", { name: "수정", exact: true }).click();
  await page.getByLabel("제목 (선택)", { exact: true }).fill("수정한 하루");
  await page.getByRole("button", { name: "메모 저장" }).click();
  await page.getByRole("button", { name: /수정한 하루/ }).click();
  page.once("dialog", (d) => d.accept());
  await page.getByRole("button", { name: "삭제", exact: true }).click();
  await expect(page.getByText("아직 적어둔 메모가 없어요")).toBeVisible();
});
test("a quick note needs neither a title nor a mood", async ({ page }) => {
  await page.getByRole("link", { name: "노트", exact: true }).click();
  await page.getByRole("button", { name: "메모 쓰기", exact: true }).click();
  await page
    .getByLabel("내용", { exact: true })
    .fill("내일 챙길 것\n충전기와 우산");
  await page.getByRole("button", { name: "메모 저장", exact: true }).click();
  await expect(
    page.getByRole("button", { name: /내일 챙길 것/ }),
  ).toBeVisible();
  await page.reload();
  await page.getByRole("button", { name: /내일 챙길 것/ }).click();
  await expect(
    page.getByRole("dialog").getByText("내일 챙길 것\n충전기와 우산"),
  ).toBeVisible();
});
test("app scrolling stops at both ends and keeps browser chrome fixed", async ({
  page,
}) => {
  await page.setViewportSize({ width: 375, height: 600 });
  const main = page.locator(".app-shell > main");
  await main.hover();
  await page.mouse.wheel(0, 5000);
  await expect
    .poll(() =>
      main.evaluate(
        (node) =>
          Math.abs(node.scrollTop - (node.scrollHeight - node.clientHeight)) <
          2,
      ),
    )
    .toBe(true);
  await page.mouse.wheel(0, 5000);
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0);
  await page.mouse.wheel(0, -5000);
  await expect.poll(() => main.evaluate((node) => node.scrollTop)).toBe(0);
  await page.mouse.wheel(0, -5000);
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0);
  await expect(page.getByText("서로 다른 시간, 같은 일상.")).toHaveCount(0);
  const top = await page.locator(".dual-clock").boundingBox();
  const header = await page.locator(".app-header").boundingBox();
  expect(top!.y - (header!.y + header!.height)).toBeLessThanOrEqual(24);
});
test("calendar creates a shared all-day event and exports backup", async ({
  page,
}) => {
  await page.getByRole("link", { name: "달력", exact: true }).click();
  await page.getByRole("button", { name: "일정 추가" }).click();
  await page.getByLabel("제목", { exact: true }).fill("우리의 약속");
  await page.getByLabel("종일 일정").check();
  await page.getByRole("button", { name: "일정 저장" }).click();
  await expect(
    page.getByRole("heading", { name: "우리의 약속" }),
  ).toBeVisible();
  await page.reload();
  await expect(
    page.getByRole("heading", { name: "우리의 약속" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "설정", exact: true }).click();
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "기록 백업하기" }).click();
  expect((await download).suggestedFilename()).toMatch(/^hazel-.*\.json$/);
});
test("screenshots and no horizontal overflow at supported mobile sizes", async ({
  page,
}) => {
  for (const width of [375, 390, 393, 430]) {
    await page.setViewportSize({ width, height: 844 });
    await expect
      .poll(() =>
        page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
      )
      .toBe(true);
  }
  await page.setViewportSize({ width: 390, height: 844 });
  await page
    .getByRole("img", { name: /아늑한 픽셀 방/ })
    .screenshot({ path: "docs/screenshots/window-mobile.png" });
  await page.screenshot({
    path: "docs/screenshots/hazel-mobile.png",
    fullPage: false,
  });
  await page.getByRole("link", { name: "노트", exact: true }).click();
  await page.screenshot({
    path: "docs/screenshots/diary-mobile.png",
    fullPage: false,
  });
  await page.getByRole("link", { name: "달력", exact: true }).click();
  await page.screenshot({
    path: "docs/screenshots/calendar-mobile.png",
    fullPage: false,
  });
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto("./");
  await page.screenshot({
    path: "docs/screenshots/hazel-desktop.png",
    fullPage: false,
  });
});

test("clear Korean copy across pages and sheets", async ({ page }) => {
  const audit = async () =>
    expect(await page.locator("body").innerText()).not.toMatch(
      /체험|데모|시뮬레이션|예시 데이터|샘플 데이터|상업적|비상업용|미검증|Firebase|Cloudflare|JSON|IANA|토큰|OUR LITTLE|A LITTLE CLOSER/,
    );
  await audit();
  await page.getByRole("button", { name: "내 상태 바꾸기" }).click();
  await audit();
  await page.screenshot({
    path: "docs/screenshots/status-mobile.png",
    fullPage: false,
  });
  await page.getByRole("button", { name: "닫기", exact: true }).click();
  await page.getByRole("switch").click();
  await audit();
  await page.getByRole("button", { name: "닫기", exact: true }).click();
  await page.getByRole("button", { name: "설정", exact: true }).click();
  await audit();
  await expect(page.getByText("이 기기에 저장", { exact: true })).toBeVisible();
  await expect(page.getByText(/다른 기기와는 공유되지/)).toBeVisible();
  await page.getByRole("dialog").evaluate((node) => (node.scrollTop = 0));
  await page.screenshot({
    path: "docs/screenshots/settings-mobile.png",
    fullPage: false,
  });
  await page.getByRole("button", { name: "닫기", exact: true }).click();
  await page.getByRole("link", { name: "노트", exact: true }).click();
  await audit();
  await page.getByRole("button", { name: "메모 쓰기", exact: true }).click();
  await audit();
  await page.screenshot({
    path: "docs/screenshots/diary-editor-mobile.png",
    fullPage: false,
  });
  await page.getByRole("button", { name: "닫기", exact: true }).click();
  await page.getByRole("link", { name: "달력", exact: true }).click();
  await audit();
  await page.getByRole("button", { name: "일정 추가", exact: true }).click();
  await audit();
  await expect(page.getByLabel("시간 선택", { exact: true })).toHaveCount(0);
  await page.screenshot({
    path: "docs/screenshots/event-editor-mobile.png",
    fullPage: false,
  });
});
