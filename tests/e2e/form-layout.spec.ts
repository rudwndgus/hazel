import { expect, test } from "@playwright/test";

test("calendar form aligns date, time and option buttons at phone widths", async ({
  page,
}) => {
  await page.goto("./#/calendar");
  await page.getByRole("button", { name: "일정 추가", exact: true }).click();
  await page.locator(".event-extra summary").first().click();
  await page.getByRole("button", { name: "10분 전", exact: true }).click();
  const form = page.locator(".event-compose");
  for (const width of [320, 360, 390, 430, 768]) {
    await page.setViewportSize({ width, height: 740 });
    for (const allDay of [false, true]) {
      await form.getByRole("checkbox", { name: "종일 일정", exact: true }).setChecked(allDay);
      const groups = [
        ".event-kind button",
        ".alarm-pills button",
        ".event-date-line input[type=date]",
        ...(allDay ? [] : [".duration-presets button", ".event-date-line input[type=time]"]),
      ];
      for (const selector of groups) {
        const sizes = await form.locator(selector).evaluateAll((nodes) =>
          nodes.map((node) => {
            const { width, height } = node.getBoundingClientRect();
            return { width, height, overflow: node.scrollWidth - node.clientWidth };
          }),
        );
        expect(sizes.length).toBeGreaterThan(1);
        for (const size of sizes) {
          expect(Math.abs(size.width - sizes[0].width)).toBeLessThan(1);
          expect(size.height).toBeGreaterThanOrEqual(44);
          expect(size.overflow).toBeLessThanOrEqual(1);
        }
      }
      expect(await form.evaluate((el) => el.scrollWidth - el.clientWidth)).toBe(0);
    }
  }
});
