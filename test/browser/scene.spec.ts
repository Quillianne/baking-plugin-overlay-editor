import { expect, test } from "./setup.ts";

test("the page for OBS follows the match and the editor", async ({ editor, page, context }) => {
  await editor.add("Ball speed");
  await page.getByRole("button", { name: "Add to OBS" }).click();
  const field = page.getByRole("dialog").getByLabel("Address");
  await expect(field).toHaveValue(/scene\.html#token=/);
  const address = await field.inputValue();

  const obs = await context.newPage();
  await obs.goto(address);
  const item = obs.locator(".item");
  // The ball does not move during the countdown.
  await expect(item).toContainText(/[1-9]\d* ?km\/h/, { timeout: 15_000 });
  await expect(obs.locator("body")).toHaveCSS("background-color", "rgba(0, 0, 0, 0)");

  await page.getByRole("dialog").getByRole("button", { name: "Close" }).click();
  await editor.field("Unit").selectOption("mph");
  await expect(item).toContainText("mph");
  await editor.field("Visible").selectOption("At some moments");
  for (const moment of ["Kick-off", "In play", "Goal"]) await editor.field(moment).uncheck();
  await expect(item).toBeHidden();
  // Still there in the editor, where it can be selected.
  await expect(editor.items.first()).toBeVisible();

  await page.getByRole("button", { name: "Add to OBS" }).click();
  await page.getByRole("button", { name: "Make a new address" }).click();
  await expect(field).not.toHaveValue(address);
  const old = await context.newPage();
  const refused = old.waitForEvent("pageerror");
  await old.goto(address);
  await refused;
  await expect(old.locator(".item")).toHaveCount(0);
  const renewed = await context.newPage();
  await renewed.goto(await field.inputValue());
  await expect(renewed.locator(".item")).toHaveCount(1);
  // The editor goes on with the new address.
  await page.getByRole("dialog").getByRole("button", { name: "Close" }).click();
  await expect(editor.items).toHaveCount(1);
});

test("fills a screen larger than the overlay, down to the bottom", async ({ editor, context }) => {
  await editor.add("Shape");
  const { id } = await editor.saved();
  const scene = await context.newPage();
  await scene.setViewportSize({ width: 2560, height: 1440 });
  await scene.goto(await editor.baking.pages.address("scene", id));
  await expect(scene.locator(".item")).toBeVisible();
  // What is really there: the size of an element does not tell that it is cut.
  const last = () => scene.evaluate(() => document.elementFromPoint(20, innerHeight - 1)?.id);
  await expect.poll(last).toBe("stage");
});
