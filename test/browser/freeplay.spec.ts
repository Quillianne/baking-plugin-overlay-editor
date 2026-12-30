import { expect, test } from "./setup.ts";

test("chooses what a scene shows in freeplay", async ({ editor, page }) => {
  await editor.add("Shape");
  await editor.field("Visible").selectOption("At some moments");
  await page.keyboard.press("Escape");
  const match = editor.items.first();
  const bar = page.getByRole("group", { name: "Preview" });
  await expect(match).toHaveCSS("opacity", "1");

  // What was made for the match does not show there by itself.
  await bar.getByRole("button", { name: "Freeplay" }).click();
  await expect(match).toBeHidden();

  // The preview goes there, to show the effect.
  await bar.getByRole("button", { name: "In play" }).click();
  const choice = editor.field("In freeplay");
  await choice.selectOption("Same as in a match");
  await expect(bar.getByRole("button", { name: "Freeplay" })).toHaveAttribute("aria-pressed", "true");
  await expect(match).toHaveCSS("opacity", "1");
  expect((await editor.saved()).freeplay).toBe("match");

  // Something of its own.
  await choice.selectOption("Its own display");
  await page.locator("aside.right").getByRole("button", { name: "Create it" }).click();
  await editor.add("Text");
  await page.keyboard.press("Escape");
  const own = editor.items.nth(1);
  await expect(own).toHaveCSS("opacity", "1");
  await expect(match).toBeHidden();
  const { items, layers, freeplay } = await editor.saved();
  expect(freeplay).toBeUndefined();
  expect(layers).toEqual([{ id: items[1]?.layer, name: "Freeplay", during: ["freeplay"] }]);
  await bar.getByRole("button", { name: "In play" }).click();
  await expect(own).toBeHidden();

  await choice.selectOption("Nothing");
  await expect(own).toBeHidden();
  await expect(match).toBeHidden();
  expect((await editor.saved()).freeplay).toBe("none");
});
