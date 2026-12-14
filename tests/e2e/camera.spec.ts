import { test, expect } from "@playwright/test";
test("overview sticks across rapid changes, room switch, and motion preference", async ({
  page,
}) => {
  await page.goto("./");
  const room = page.locator("canvas.room-canvas");
  await expect(room).toHaveAttribute("data-zoom", "2.85");
  await page.getByRole("button", { name: "방 전체 보기" }).click();
  await expect(room).toHaveAttribute("data-zoom", "1.00");
  const choose = async (name: string) => {
    await page.getByRole("button", { name: "내 상태 바꾸기" }).click();
    await page.getByRole("button", { name, exact: true }).click();
  };
  await choose("식사 중");
  await choose("운동 중");
  await expect(room).toHaveAttribute("data-scene", "exercising");
  await page.getByRole("button", { name: "너의 방" }).click();
  await expect(room).toHaveAttribute("data-scene", "away");
  await page.getByRole("button", { name: "나의 방" }).click();
  await expect(room).toHaveAttribute("data-scene", "exercising");
  await expect(room).toHaveAttribute("data-zoom", "1.00");
  await page.getByRole("button", { name: "가까이 보기" }).click();
  await expect(room).toHaveAttribute("data-zoom", "2.43");
  await page.emulateMedia({ reducedMotion: "reduce" });
  await choose("자는 중");
  await expect(room).toHaveAttribute("data-scene", "sleeping");
  await expect(room).toHaveAttribute("data-zoom", "2.55");
});
