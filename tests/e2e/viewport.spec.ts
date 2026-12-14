import { test, expect } from "@playwright/test";
test("mobile pinch keeps the viewport at its initial scale", async ({
  browser,
}) => {
  const context = await browser.newContext({
    isMobile: true,
    hasTouch: true,
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 3,
  });
  const page = await context.newPage();
  await page.goto(process.env.HAZEL_TEST_URL || "http://127.0.0.1:5173/hazel/");
  const session = await context.newCDPSession(page);
  await session.send("Input.synthesizePinchGesture", {
    x: 190,
    y: 300,
    scaleFactor: 1.8,
    relativeSpeed: 400,
    gestureSourceType: "touch",
  });
  expect(await page.evaluate(() => window.visualViewport?.scale)).toBe(1);
  await context.close();
});
test("blocks zoom gestures while preserving normal scrolling and controls", async ({
  page,
}) => {
  await page.goto("./");
  await expect(
    page.getByRole("button", { name: "설정", exact: true }),
  ).toBeVisible();
  const state = await page.evaluate(() => {
    const wheel = new WheelEvent("wheel", {
      ctrlKey: true,
      cancelable: true,
      bubbles: true,
      deltaY: -100,
    });
    document.dispatchEvent(wheel);
    const scroll = new WheelEvent("wheel", {
      cancelable: true,
      bubbles: true,
      deltaY: 100,
    });
    document.dispatchEvent(scroll);
    const gesture = new Event("gesturestart", {
      cancelable: true,
      bubbles: true,
    });
    document.dispatchEvent(gesture);
    return {
      viewport: document
        .querySelector("meta[name=viewport]")
        ?.getAttribute("content"),
      touch: getComputedStyle(document.documentElement).touchAction,
      wheelBlocked: wheel.defaultPrevented,
      scrollBlocked: scroll.defaultPrevented,
      gestureBlocked: gesture.defaultPrevented,
    };
  });
  expect(state.viewport).toContain("user-scalable=no");
  expect(state.touch).toBe("pan-x pan-y");
  expect(state.wheelBlocked).toBe(true);
  expect(state.gestureBlocked).toBe(true);
  expect(state.scrollBlocked).toBe(false);
  await page.getByRole("button", { name: "설정", exact: true }).click();
  await page.getByLabel("이름", { exact: true }).fill("새 이름");
  await expect(page.getByLabel("이름", { exact: true })).toHaveValue("새 이름");
});
