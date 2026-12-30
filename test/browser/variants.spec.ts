import type { Item } from "../../src/shared/scene.ts";
import { expect, test } from "./setup.ts";

const dial = "test/browser/fixtures/dial";

test.describe("with the original", () => {
  test.use({ plugins: ["examples/ball-speed", dial] });

  test("an element changes appearance and keeps its place", async ({ editor, page }) => {
    const cards = page.locator(".palette .cards");
    await expect(cards.getByRole("button", { name: "Ball speed" })).toBeVisible();
    await expect(cards.getByRole("button", { name: "Round speed" })).toHaveCount(0);
    // Looking for the variant finds its element.
    await page.getByRole("searchbox").fill("round");
    await editor.add("Ball speed");
    await editor.field("Unit").selectOption("mph");
    const before = await editor.item();

    const looks = page.getByRole("group", { name: "Appearance" });
    const preview = looks.frameLocator("iframe").locator(".item");
    await expect(preview).toHaveText([/mph/, /dial mph 8/]);
    await looks.getByRole("button", { name: "Round speed" }).click();
    await expect(editor.items).toHaveText("dial mph 8");
    await expect(looks.getByRole("button", { name: "Round speed" })).toHaveAttribute("aria-pressed", "true");
    const { variant, variants, ...rest } = await editor.item();
    expect(rest).toEqual(before);
    expect(variant).toBe("test.dial/dial");
    expect(variants).toEqual({ "test.dial/dial": { version: 1, props: { unit: "mph" } } });

    await editor.field("Ticks").fill("12");
    await editor.field("Unit").selectOption("km/h");
    await expect(editor.items).toHaveText("dial kmh 12");
    const obs = await page.context().newPage();
    const { id } = await editor.saved();
    await obs.goto(await editor.baking.pages.address("scene", id));
    await expect(obs.locator(".item")).toHaveText("dial kmh 12");

    await looks.getByRole("button", { name: "Ball speed" }).click();
    await expect(obs.locator(".item")).toContainText("km/h");
    await expect(editor.field("Ticks")).toHaveCount(0);
    await page.keyboard.press("Control+z");
    await expect(obs.locator(".item")).toHaveText("dial kmh 12");
  });

  test("the element replaces a variant whose plugin is gone", async ({ editor, page }) => {
    await editor.add("Ball speed");
    const scene = await editor.saved();
    const variants = { "not.there/x": { version: 1, props: {} } };
    Object.assign(scene.items[0] as Item, { variant: "not.there/x", variants });
    await editor.baking.call("baking.scenes@1/save", { scene });
    await editor.items.first().waitFor();
    await expect(editor.items).toContainText("km/h");
    await page.getByRole("tab", { name: "Layers" }).click();
    await page.locator(".left li").first().getByRole("button").first().click();
    await expect(page.getByText("The chosen appearance comes from “not.there”")).toBeVisible();
  });

  test("a variant placed without its original can go back to it", async ({ editor, page }) => {
    await editor.add("Ball speed");
    const scene = await editor.saved();
    // As the next test saves it.
    Object.assign(scene.items[0] as Item, {
      version: 0,
      props: { unit: "mph" },
      variant: "test.dial/dial",
      variants: { "test.dial/dial": { version: 1, props: { unit: "mph" } } },
    });
    await editor.baking.call("baking.scenes@1/save", { scene });
    await expect(editor.items).toHaveText("dial mph 8");
    await page.getByRole("tab", { name: "Layers" }).click();
    await page.locator(".left li").first().getByRole("button").first().click();
    await page.getByRole("group", { name: "Appearance" }).getByRole("button", { name: "Ball speed" }).click();
    await expect(editor.items).toContainText("mph");
    expect((await editor.item()).version).toBe(1);
  });
});

test.describe("without the original", () => {
  test.use({ plugins: [dial] });

  test("a variant is an element like the others", async ({ editor, page }) => {
    const own = page.locator(".palette").getByRole("region", { name: "Dial" });
    await expect(own.getByRole("button", { name: "Round speed" })).toBeVisible();
    await editor.add("Round speed");
    await expect(editor.items).toHaveText("dial kmh 8");
    await expect(page.getByRole("heading", { name: "Round speed" })).toBeVisible();
    await expect(page.getByRole("group", { name: "Appearance" })).toHaveCount(0);
    await editor.field("Unit").selectOption("mph");
    await expect(editor.items).toHaveText("dial mph 8");
    expect(await editor.item()).toMatchObject({
      plugin: "example.ball-speed",
      element: "ball",
      version: 0,
      props: { unit: "mph" },
      variant: "test.dial/dial",
      variants: { "test.dial/dial": { version: 1, props: { unit: "mph" } } },
    });
  });

  test("a theme is chosen from pictures of the element", async ({ editor, page }) => {
    await editor.add("Round speed");
    await editor.field("Ticks").fill("12");
    const themes = page.getByRole("group", { name: "Theme" });
    const preview = themes.frameLocator("iframe").locator(".item");
    await expect(preview).toHaveText(["dial kmh 12", "dial kmh 12 bold", "dial kmh 12 round"]);
    await expect(themes.getByRole("button", { name: "Plain" })).toHaveAttribute("aria-pressed", "true");
    // Only the pictures, not a list as well.
    await expect(page.locator("aside.right").getByRole("combobox", { name: "Theme" })).toHaveCount(0);

    await themes.getByRole("button", { name: "Bold" }).click();
    await expect(editor.items).toHaveText("dial kmh 12 bold");
    await expect(themes.getByRole("button", { name: "Bold" })).toHaveAttribute("aria-pressed", "true");
    await page.keyboard.press("Control+z");
    await expect(editor.items).toHaveText("dial kmh 12");
  });
});
