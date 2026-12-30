import { expect, test } from "./setup.ts";

test("goes through a goal as the game does", async ({ editor, page }) => {
  await editor.add("Full");
  await editor.add("Shape");
  await editor.field("Visible").selectOption("At some moments");
  for (const moment of ["Kick-off", "In play", "Goal"]) await editor.field(moment).uncheck();
  await editor.field("Goal replay").check();
  const [full, shape] = [editor.items.first(), editor.items.nth(1)];
  const bar = page.getByRole("group", { name: "Preview" });
  const lit = bar.getByRole("group", { name: "Moment" }).locator("[aria-pressed=true]");
  await expect(lit).toHaveText("In play");
  await expect(full.locator("#preview")).toHaveText("true");
  await expect(shape).toHaveCSS("opacity", "0.25");

  await bar.getByRole("button", { name: "Play a goal" }).click();
  // What the viewers would see: nothing is dimmed, and there are no examples.
  await expect(full.locator("#preview")).toHaveText("false");
  await expect(shape).toBeHidden();
  await expect(lit).toHaveText("Goal");
  await expect(full.locator("#goals")).toHaveText("1");
  await expect(lit).toHaveText("Replay");
  await expect(shape).toHaveCSS("opacity", "1");
  await expect(lit).toHaveText("Kick-off", { timeout: 8000 });
  await expect(lit).toHaveText("In play");
  await expect(full.locator("#preview")).toHaveText("true");
  await expect(bar.getByRole("button", { name: "Play a goal" })).toBeVisible();
});

test("a chosen moment ends the goal being played", async ({ editor, page }) => {
  await editor.add("Full");
  const bar = page.getByRole("group", { name: "Preview" });
  const lit = bar.getByRole("group", { name: "Moment" }).locator("[aria-pressed=true]");
  await bar.getByRole("button", { name: "End", exact: true }).click();
  await expect(lit).toHaveText("End");
  await bar.getByRole("button", { name: "Play a goal" }).click();
  await expect(lit).toHaveText("Goal");
  await bar.getByRole("button", { name: "End", exact: true }).click();
  await expect(bar.getByRole("button", { name: "Play a goal" })).toBeVisible();
  // Longer than what was left of the goal.
  await page.waitForTimeout(4500);
  await expect(lit).toHaveText("End");
});

test("only shows what really happens in the real game", async ({ editor, page }) => {
  await editor.add("Full");
  const preview = editor.items.first().locator("#preview");
  const bar = page.getByRole("group", { name: "Preview" });
  await expect(preview).toHaveText("true");
  await bar.getByRole("button", { name: "Real game" }).click();
  await expect(preview).toHaveText("false");
  await expect(bar.getByRole("group", { name: "Moment" }).locator("[aria-pressed=true]")).toHaveCount(0);
  // Where the simulated match is.
  await expect(bar.getByRole("group", { name: "Moment" }).locator(".now")).toHaveCount(1);
  await bar.getByRole("button", { name: "Goal", exact: true }).click();
  await expect(preview).toHaveText("true");
});

test("shows what is for a player or a spectator, with its animation", async ({ editor, page }) => {
  await editor.add("Shape");
  await editor.add("Full");
  await editor.field("Seen as").selectOption("Player");
  await editor.field("Appears").selectOption("On the left");
  const full = editor.items.nth(1);
  // Selected, so it can still be seen.
  await expect(full).toHaveCSS("opacity", "0.25");
  await page.keyboard.press("Escape");
  await expect(full).toBeHidden();
  const bar = page.getByRole("group", { name: "Preview" });
  await bar.getByRole("button", { name: "Player" }).click();
  await expect(full).toHaveCSS("opacity", "1");
  await expect(bar.locator("[aria-pressed=true]")).toHaveText(["Player", "In play"]);
  expect(await editor.item(1)).toMatchObject({
    viewer: "player",
    motion: { in: "left", out: "fade", duration: 400 },
  });

  // Only at the goal: it comes and goes with its animations.
  await page.getByRole("tab", { name: "Layers" }).click();
  await page.locator(".left").getByRole("button", { name: "Full" }).first().click();
  await editor.field("Visible").selectOption("At some moments");
  for (const moment of ["Kick-off", "In play"]) await editor.field(moment).uncheck();
  await page.keyboard.press("Escape");
  await bar.getByRole("button", { name: "Play a goal" }).click();
  await expect(full).toBeHidden();
  await expect(full).toBeVisible();
  await expect(bar.locator("[aria-pressed=true]").nth(1)).toHaveText("Replay");
  await expect(full).toBeHidden();
});

test("keeps the preview on one line in a small window", async ({ editor, page }) => {
  await editor.add("Full");
  await page.setViewportSize({ width: 900, height: 600 });
  const bar = page.getByRole("group", { name: "Preview" });
  const moment = bar.getByRole("combobox", { name: "Moment" });
  await expect(moment).toHaveValue("playing");
  await moment.selectOption("End");
  await expect(moment).toHaveValue("ended");
  expect((await page.locator("footer").boundingBox())?.height).toBeLessThan(50);

  await bar.getByRole("button", { name: "Real game" }).click();
  await expect(moment).toHaveValue("");
  await moment.selectOption("Goal");
  await expect(bar.getByRole("button", { name: "Real game" })).toHaveAttribute("aria-pressed", "false");
});
