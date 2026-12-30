import { expect, test } from "./setup.ts";

test("the screen chosen by hand wins until automatic", async ({ editor, page, context }) => {
  await editor.add("Shape");
  await editor.field("Visible").selectOption("At some moments");
  for (const moment of ["Kick-off", "In play", "Goal"]) await editor.field(moment).uncheck();
  await editor.field("Waiting screen").check();
  await editor.saved();

  // The preview shows it without touching the stream.
  await page.getByRole("group", { name: "Preview" }).getByRole("button", { name: "Waiting" }).click();
  await expect(editor.items.first()).toHaveCSS("opacity", "1");

  await page.getByRole("button", { name: "Add to OBS" }).click();
  const field = page.getByRole("dialog").getByLabel("Address");
  await expect(field).toHaveValue(/scene\.html#token=/);
  const address = await field.inputValue();
  await page.getByRole("dialog").getByRole("button", { name: "Close" }).click();
  const obs = await context.newPage();
  await obs.goto(address);
  const item = obs.locator(".item");
  await expect(item).toHaveCount(1);
  await expect(item).toBeHidden();

  await page.getByRole("button", { name: /^On stream/ }).click();
  const menu = page.getByRole("group", { name: "On stream" });
  await menu.getByRole("button", { name: "Waiting" }).click();
  await expect(item).toBeVisible();
  // Another plugin has no say.
  await editor.baking.call("baking.scenes@1/showScreen", { screen: null });
  await expect(menu.getByRole("button", { name: "Waiting" })).toHaveAttribute("aria-pressed", "true");
  await expect(item).toBeVisible();
  await menu.getByRole("button", { name: "Match" }).click();
  await expect(item).toBeHidden();
  await menu.getByRole("button", { name: "Automatic" }).click();
  await expect(page.getByRole("button", { name: /^On stream Automatic/ })).toBeVisible();
});

test("starts and stops the countdown", async ({ editor, page }) => {
  await page.getByRole("button", { name: /^On stream/ }).click();
  const menu = page.getByRole("group", { name: "On stream" });
  await menu.getByLabel("Countdown").fill("10");
  await menu.getByRole("button", { name: "Start" }).click();
  await expect(menu).toContainText("Countdown until");
  const until = await new Promise<number>((resolve) => {
    const stop = editor.baking.watch<{ until: number }>("baking.scenes@1/screen", (value) => {
      resolve(value.until);
      queueMicrotask(() => stop());
    });
  });
  expect(Math.abs(until - Date.now() - 600_000)).toBeLessThan(20_000);
  await menu.getByRole("button", { name: "Stop" }).click();
  await expect(menu.getByRole("button", { name: "Start" })).toBeVisible();
});

test("choosing a screen shows it in the preview, or helps to make it", async ({ editor, page }) => {
  await page.getByRole("button", { name: /^On stream/ }).click();
  const menu = page.getByRole("group", { name: "On stream" });
  const moment = (name: string) =>
    page.getByRole("group", { name: "Preview" }).getByRole("button", { name, exact: true });
  await menu.getByRole("button", { name: "Break" }).click();
  await expect(moment("Break")).toHaveAttribute("aria-pressed", "true");
  await expect(menu).toContainText("nothing made for “Break screen”");

  await menu.getByRole("button", { name: "Create it" }).click();
  await expect(menu).toHaveCount(0);
  await editor.add("Text");
  const { layers, items } = await editor.saved();
  expect(layers).toEqual([{ id: items[0]?.layer, name: "Break screen", during: ["paused"] }]);

  await page.getByRole("button", { name: /^On stream/ }).click();
  await expect(menu).not.toContainText("nothing made");
  await menu.getByRole("button", { name: "Automatic" }).click();
  await expect(moment("In play")).toHaveAttribute("aria-pressed", "true");
});
