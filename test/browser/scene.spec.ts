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
  await expect(item).toContainText(/[1-9]\d* ?km\/h/);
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
  await obs.goto("about:blank");
  await obs.goto(address);
  await expect(obs.locator(".item")).toHaveCount(0);
  await obs.goto(await field.inputValue());
  await obs.reload();
  await expect(obs.locator(".item")).toHaveCount(1);
  // The editor goes on with the new address.
  await page.getByRole("dialog").getByRole("button", { name: "Close" }).click();
  await expect(editor.items).toHaveCount(1);
});
