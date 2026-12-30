import type { Page } from "@playwright/test";
import { expect, test } from "./setup.ts";

const SIZES = [
  { width: 1920, height: 1080 },
  { width: 1720, height: 720 },
  { width: 1024, height: 768 },
];

const box = (page: Page) => page.locator(".item").first().boundingBox();

test("moves elements above the game, exactly where the scene shows them", async ({
  app,
  editor,
  context,
}) => {
  await editor.add("Shape");
  const { id } = await editor.saved();
  const scene = await context.newPage();
  await scene.goto(await editor.baking.pages.address("scene", id));

  const url = new URL(app.editor);
  url.search = `?language=en&inGame=scene&variant=${id}`;
  const game = await context.newPage();
  await game.goto(url.href);
  const element = game.frameLocator("iframe").locator(".item").first();
  await expect(game.getByText("Drag the elements to move them.")).toBeVisible();
  await expect(game.locator("body")).toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
  await expect(game.locator(".scene")).toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
  await expect(element).toBeVisible();

  for (const size of SIZES) {
    await scene.setViewportSize(size);
    await game.setViewportSize(size);
    await expect(async () => {
      const [seen, edited] = [await box(scene), await element.boundingBox()];
      for (const side of ["x", "y", "width", "height"] as const) {
        expect(edited?.[side]).toBeCloseTo(seen?.[side] as number, 0);
      }
    }).toPass({ timeout: 5000 });
  }

  const from = await box(scene);
  const [x, y] = [(from?.x ?? 0) + 60, (from?.y ?? 0) + 20];
  // Escape gives up the move, and must not close the window.
  await game.mouse.move(x, y);
  await game.mouse.down();
  await game.mouse.move(x - 100, y - 100, { steps: 4 });
  await game.keyboard.press("Escape");
  await game.mouse.up();
  expect(game.isClosed()).toBe(false);
  expect(await editor.item()).toMatchObject({ x: 720, y: 480 });

  await game.mouse.move(x, y);
  await game.mouse.down();
  await game.mouse.move(x - 150, y - 90, { steps: 4 });
  await game.mouse.up();
  await expect(async () => {
    const to = await box(scene);
    expect(to?.x).toBeCloseTo((from?.x ?? 0) - 150, -1);
    expect(to?.y).toBeCloseTo((from?.y ?? 0) - 90, -1);
  }).toPass({ timeout: 5000 });

  const closed = game.waitForEvent("close");
  await game.evaluate(() => (window.close = () => document.title = "closed"));
  await game.getByRole("button", { name: "Done" }).click();
  await expect(game).toHaveTitle("closed");
  await game.close();
  await closed;
});

test("does not hide the game when no scene exists", async ({ app, page }) => {
  const url = new URL(app.editor);
  url.search = "?language=en&inGame=scene";
  await page.goto(url.href);
  await expect(page.getByText("No overlay yet.")).toBeVisible();
  await expect(page.locator("body")).toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
  await page.evaluate(() => (window.close = () => document.title = "closed"));
  await page.keyboard.press("Escape");
  await expect(page).toHaveTitle("closed");
});
