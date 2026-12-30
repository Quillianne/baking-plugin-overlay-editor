import { expect, test } from "./setup.ts";

test("goes through a goal as the game does", async ({ editor, page }) => {
  await editor.add("Full");
  await editor.add("Shape");
  await editor.field("Visible").selectOption("At some moments");
  for (const moment of ["Kick-off", "In play", "Goal"]) await editor.field(moment).uncheck();
  await editor.field("Goal replay").check();
  const [full, shape] = [editor.items.first(), editor.items.nth(1)];
  const bar = page.getByRole("group", { name: "Preview" });
  const lit = bar.locator(".moments [aria-pressed=true]");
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
  const lit = bar.locator(".moments [aria-pressed=true]");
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
  await expect(bar.locator(".moments [aria-pressed=true]")).toHaveCount(0);
  // Where the simulated match is.
  await expect(bar.locator(".now")).toHaveCount(1);
  await bar.getByRole("button", { name: "Goal", exact: true }).click();
  await expect(preview).toHaveText("true");
});
