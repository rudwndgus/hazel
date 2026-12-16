import { expect, test } from "@playwright/test";

test("linked and standalone memory forms keep the selected date and field edges", async ({
  page,
}) => {
  await page.goto("./#/calendar");
  const button = (name: string) => page.getByRole("button", { name, exact: true });
  const selected = page.locator('.calendar-grid button[aria-pressed="true"]');
  const today = (await selected.getAttribute("aria-label"))!.slice(0, 10);
  const yesterday = new Date(Date.parse(today) - 86400000).toISOString().slice(0, 10);
  if (today.endsWith("-01")) await button("이전 달").click();
  await page.locator(`.calendar-grid button[aria-label^="${yesterday}"]`).click();
  await button("일정 추가").click();
  await page.getByLabel("제목", { exact: true }).fill("함께 기억하고 싶은 긴 일정 ".repeat(6));
  await page.getByLabel("종일 일정", { exact: true }).check();
  await button("일정 저장").click();
  const form = page.locator(".memory-editor");
  const checkFields = async () => {
    await expect(form.getByLabel("날짜")).toHaveValue(yesterday);
    for (const width of [320, 360, 390, 430, 768]) {
      await page.setViewportSize({ width, height: 740 });
      const fields = await form.evaluate((el) => {
        const box = el.getBoundingClientRect();
        return Array.from(el.querySelectorAll("label > :is(input,select,textarea),button.primary"),
          (field) => {
            const rect = field.getBoundingClientRect();
            return [Math.abs(rect.left - box.left), Math.abs(rect.right - box.right), rect.height];
          });
      });
      expect(fields).toHaveLength(6);
      for (const [left, right, height] of fields) {
        expect(Math.max(left, right)).toBeLessThan(1);
        expect(height).toBeGreaterThanOrEqual(44);
      }
      expect(fields[0][2]).toBe(fields[1][2]);
    }
  };
  for (const action of ["이날의 기록 남기기", "기록"]) {
    await button(action).click();
    await checkFields();
    await form.getByLabel("제목").fill(action + " 확인");
    await button("기록 저장").click();
    await button(action + " 확인").click();
    await button("기록 수정").click();
    await checkFields();
    await button("기록 저장").click();
    await expect(form).toHaveCount(0);
    await button("닫기").click();
  }
});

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
