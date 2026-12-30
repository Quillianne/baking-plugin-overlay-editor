import { expect, test } from "./setup.ts";

test.use({ plugins: ["test/browser/fixtures/templates"] });

test("a ready-made overlay becomes a scene like the others", async ({ editor, page }) => {
  // The fixture chose the empty scene.
  await expect(editor.items).toHaveCount(0);
  const scenes = page.getByRole("combobox", { name: "Overlays" });
  const choose = async () => {
    await page.getByRole("button", { name: "New overlay" }).click();
    await page.getByRole("dialog", { name: "New overlay" }).getByRole("button", { name: "Big title" }).click();
  };
  await page.getByRole("button", { name: "New overlay" }).click();
  const picture = page.getByRole("dialog").getByRole("button", { name: "Big title" }).locator("img");
  await expect.poll(() => picture.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0);
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(scenes.getByRole("option")).toHaveCount(1);

  await choose();
  await expect(editor.items).toHaveText(["Ready", "Set"]);
  await expect(scenes.locator("option:checked")).toHaveText("Big title");
  await page.getByRole("tab", { name: "Layers" }).click();
  await expect(page.locator(".left")).toContainText("Top");
  await page.locator(".left").getByRole("button", { name: "Words" }).first().click();
  await editor.field("Text").fill("Changed");
  await expect(editor.items).toHaveText(["Changed", "Set"]);

  // The template itself did not change.
  await choose();
  await expect(scenes.locator("option:checked")).toHaveText("Big title 2");
  await expect(editor.items).toHaveText(["Ready", "Set"]);
});

test("says when a ready-made overlay cannot be opened", async ({ editor, page }) => {
  await expect(editor.items).toHaveCount(0);
  await page.getByRole("button", { name: "New overlay" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Broken" }).click();
  await expect(page.getByRole("alert")).toContainText("“Broken” could not be opened.");
});

test("a ready-made overlay can have several looks", async ({ editor, page }) => {
  await page.getByRole("button", { name: "New overlay" }).click();
  const family = page.getByRole("region", { name: "In colours" });
  await expect(family.getByRole("button")).toHaveText(["Blue", "Green"]);
  await family.getByRole("button", { name: "Blue" }).click();
  await expect(page.locator(".scenes option:checked")).toHaveText("In colours");
  const { items } = await editor.saved(1);
  // Only the first one had a colour, and none has a slant.
  expect(items.map(({ props }) => props)).toEqual([
    { text: "Ready", color: "#0000ff" },
    { text: "Set" },
  ]);
});

test("the app can ask for a new overlay", async ({ app, editor, page }) => {
  await expect(editor.items).toHaveCount(0);
  const address = new URL(app.editor);
  address.searchParams.set("create", "scene");
  await page.goto(address.href);
  const dialog = page.getByRole("dialog", { name: "New overlay" });
  await dialog.getByRole("button", { name: "Big title" }).click();
  await expect(page.locator(".scenes option:checked")).toHaveText("Big title");
  await expect(page.locator(".scenes option")).toHaveCount(2);

  // Loading the page again does not ask again.
  await page.reload();
  await expect(page.locator(".scenes option")).toHaveCount(2);
  await expect(dialog).toHaveCount(0);
});
