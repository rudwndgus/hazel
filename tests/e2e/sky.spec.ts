import { test, expect } from "@playwright/test";
test("fold, restore, reveal, draw, link and finish a wish", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("./#/sky");
  const btn = (name: string) => page.getByRole("button", { name, exact: true }),
    click = (name: string) => btn(name).click();
  const input = page.getByLabel("소원", { exact: true });
  await expect(btn("우리의 별 0개")).toBeVisible();
  await input.fill("  ");
  await expect(btn("별로 접어 보내기")).toBeDisabled();
  const wish = "같이 겨울 바다 보러 가기";
  await input.fill(wish);
  await page.getByLabel("비밀로 하기").check();
  await page.context().setOffline(true);
  await click("별로 접어 보내기");
  await expect(page.getByText(/연결을 확인한 뒤/)).toBeVisible();
  await expect(input).toHaveValue(wish);
  await page.context().setOffline(false);
  await click("별로 접어 보내기");
  await expect(btn("우리의 별 1개")).toBeVisible();
  await page.reload();
  await click("오늘 우리 뭐 할까?");
  await expect(page.getByText(/아직 뽑을/)).toBeVisible();
  await click("나의 별 모아보기");
  await click("공개");
  await expect(btn(wish)).toHaveCount(0);
  await click("비밀");
  await click(wish);
  await expect(btn("우리 이거 하자!")).toHaveCount(0);
  page.on("dialog", (d) => d.accept());
  await click("비밀 해제");
  await expect(btn("우리 이거 하자!")).toBeVisible();
  await click("다시 하늘로");
  await click("오늘 우리 뭐 할까?");
  await expect(page.locator(".wish-read")).toHaveCount(0);
  await click("별 펼치기");
  await expect(page.locator(".wish-read p")).toHaveText(wish);
  await click("우리 이거 하자!");
  await expect(page.getByLabel("제목", { exact: true })).toHaveValue(wish);
  await page.getByLabel("시작 날짜").fill("2030-01-01");
  await click("일정 저장");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await click("추억 남기기");
  await click("기록 저장");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(page.getByText("연결된 일정 보기")).toBeVisible();
  await expect(page.getByText("추억 보기")).toBeVisible();
  await click("소원을 이뤘어요");
  await click("다시 하늘로");
  await click("오늘 우리 뭐 할까?");
  await expect(page.getByText(/아직 뽑을/)).toBeVisible();
  await click("나의 별 모아보기");
  await click("이룬 소원");
  await click("하늘에서 별 찾기");
  await expect(page.locator(".firmament")).toHaveAttribute("data-zoom", "3.00");
  await click("나의 별 모아보기");
  await click(wish);
  await click("삭제");
  await expect(btn("우리의 별 0개")).toBeVisible();
});
test("the keyboard leaves room for the wish, and sky colors stay on this route", async ({
  page,
}) => {
  await page.goto("./#/sky");
  const paper = page.getByLabel("소원", { exact: true }),
    nav = page.locator(".bottom-nav");
  await expect(nav).toHaveCSS("background-color", "rgb(64, 40, 31)");
  await expect(page.locator(".app-header")).toHaveCSS(
    "background-color",
    "rgb(37, 25, 22)",
  );
  await page.getByRole("button", { name: "작성란 접기" }).click();
  await page.getByRole("button", { name: "소원 쓰기" }).click();
  await expect(paper).toBeFocused();
  await expect(paper).toHaveValue("");
  await page.setViewportSize({ width: 390, height: 448 });
  await expect(nav).toBeHidden();
  await expect(page.locator(".paper-stack")).toBeInViewport({ ratio: 1 });
  await expect(paper).toBeInViewport({ ratio: 1 });
  await paper.fill("함께 밤하늘 보기");
  await page.setViewportSize({ width: 390, height: 448 });
  await expect(nav).toBeHidden();
  await expect(paper).toBeInViewport({ ratio: 1 });
  await expect(
    page.getByRole("button", { name: "별로 접어 보내기" }),
  ).toBeInViewport({ ratio: 1 });
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(nav).toBeVisible();
  await expect(paper).toHaveValue("함께 밤하늘 보기");
  await nav.getByText("창문").click();
  await expect(nav).not.toHaveCSS("background-color", "rgb(64, 40, 31)");
});
test("draw resolves to one actual star only after the dance", async ({
  page,
}) => {
  await page.goto("./#/sky");
  const button = (name: string) =>
    page.getByRole("button", { name, exact: true });
  await page.getByLabel("소원", { exact: true }).fill("첫눈");
  await button("별로 접어 보내기").click();
  await expect(page.locator("[data-motion=send]")).toBeVisible();
  await expect(page.locator(".paper-stack.released")).toHaveCount(1);
  await expect(button("우리의 별 1개")).toBeVisible({ timeout: 7500 });
  await button("오늘 우리 뭐 할까?").click();
  await expect(page.locator("[data-motion=draw]")).toBeVisible();
  await button("별 펼치기").click();
  await expect(page.locator(".wish-read p")).toHaveText("첫눈");
});

test("empty paper is reachable before typing with delayed viewport events", async ({
  page,
}) => {
  await page.addInitScript(() =>
    Object.defineProperty(navigator, "maxTouchPoints", { value: 5 }),
  );
  await page.goto("./#/sky");
  const paper = page.getByLabel("소원", { exact: true });
  await paper.focus();
  const visible = () =>
    paper.evaluate((el) => {
      const r = el.getBoundingClientRect();
      return (
        document.activeElement === el &&
        r.top > 0 &&
        r.bottom < 435 &&
        document.elementFromPoint(r.left + 24, r.top + 24) === el
      );
    });
  await expect.poll(visible).toBe(true);
  await page.evaluate(() => {
    const vv = window.visualViewport!;
    Object.defineProperties(vv, {
      height: { value: 435 },
      offsetTop: { value: 67 },
    });
    vv.dispatchEvent(new Event("resize"));
    vv.dispatchEvent(new Event("scroll"));
  });
  await expect(paper).toHaveValue("");
  await expect.poll(visible).toBe(true);
  const before = await paper.boundingBox();
  await paper.fill("별");
  expect(await paper.boundingBox()).toEqual(before);
});
