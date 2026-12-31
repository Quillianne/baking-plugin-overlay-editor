import { expect, test } from "./setup.ts";

test("adds elements by a click or by dragging them", async ({ editor, page }) => {
  await editor.add("Shape");
  expect(await editor.item()).toMatchObject({ x: 720, y: 480, width: 480, height: 120 });
  await expect(editor.items).toHaveCount(1);

  const card = await page.locator(".palette .cards").getByRole("button", { name: "Ball speed" }).boundingBox();
  const target = await editor.at(400, 200);
  await page.mouse.move((card?.x ?? 0) + 10, (card?.y ?? 0) + 10);
  await page.mouse.down();
  await page.mouse.move(target.x, target.y, { steps: 5 });
  await page.mouse.up();
  const dropped = await editor.item(1);
  expect(dropped.x + 140).toBeCloseTo(400, -1);
  expect(dropped.y + 45).toBeCloseTo(200, -1);
  expect((await editor.saved()).items).toHaveLength(2);
  await expect(editor.items.nth(1)).toContainText("km/h");
});

test("opens the scene that was chosen in the app", async ({ app, editor, page }) => {
  const { id } = await editor.saved();
  await page.getByRole("button", { name: "New overlay" }).click();
  const scenes = page.getByRole("combobox", { name: "Overlays" });
  await expect(scenes).not.toHaveValue(id);

  const url = new URL(app.editor);
  url.search = `?language=en&edit=scene&variant=${id}`;
  await page.goto(url.href);
  await expect(scenes).toHaveValue(id);

  // It was deleted since: another one is better than nothing.
  url.search = "?language=en&edit=scene&variant=gone";
  await page.goto(url.href);
  await expect(scenes).toHaveValue(id);
});

test("moves, snaps, resizes and turns with the mouse", async ({ editor, page }) => {
  await editor.add("Shape");
  await editor.drag([800, 540], [300, 301]);
  const moved = await editor.item();
  expect(moved.x).toBeCloseTo(220, -1);
  expect(moved.y).toBeCloseTo(241, -1);
  // Close to the left edge of the scene: it sticks to it.
  await editor.drag([moved.x + 100, moved.y + 60], [108, moved.y + 60]);
  expect((await editor.item()).x).toBe(0);

  const { y } = await editor.item();
  await editor.drag([480, y + 120], [700, y + 300]);
  const larger = await editor.item();
  expect(larger).toMatchObject({ x: 0, y });
  expect(larger.width).toBeCloseTo(700, -1);
  expect(larger.height).toBeCloseTo(300, -1);

  await page.keyboard.down("Shift");
  const spin = await page.locator(".spin").boundingBox();
  await page.mouse.move((spin?.x ?? 0) + 10, (spin?.y ?? 0) + 10);
  await page.mouse.down();
  const right = await editor.at(larger.width + 100, y + larger.height / 2);
  await page.mouse.move(right.x, right.y, { steps: 5 });
  await page.mouse.up();
  await page.keyboard.up("Shift");
  expect((await editor.item()).rotation).toBe(90);

  await page.keyboard.press("Control+z");
  await page.keyboard.press("Control+z");
  expect(await editor.item()).toMatchObject({ width: 480, height: 120 });
  await page.keyboard.press("Control+Shift+z");
  expect((await editor.item()).width).toBe(larger.width);
});

test("saves nothing of a move before it ends", async ({ editor, page }) => {
  await editor.add("Shape");
  const start = await editor.at(960, 540);
  const end = await editor.at(1100, 700);
  await page.mouse.move(start.x, start.y);
  await page.mouse.down();
  await page.mouse.move(end.x, end.y, { steps: 4 });
  // The new shape is saved during the move, but stays where it was.
  const { x, y } = await editor.item();
  await page.keyboard.press("Escape");
  await page.mouse.up();
  await expect(editor.field("X")).toHaveValue(String(x));
  await expect(editor.field("Y")).toHaveValue(String(y));
  expect(await editor.item()).toMatchObject({ x, y });
});

test("selects several items, groups and aligns them", async ({ editor, page }) => {
  await editor.add("Shape");
  await editor.drag([800, 540], [200, 140]);
  await editor.add("Text");
  await editor.drag([100, 40], [1900, 1000]);
  await expect(page.getByRole("heading", { name: "2 elements selected" })).toBeVisible();
  await page.getByRole("button", { name: "Group", exact: true }).click();
  await page.getByRole("button", { name: "Align: Left" }).click();
  const [shape, text] = (await editor.saved()).items;
  expect(shape?.group).toBeTruthy();
  expect(text?.group).toBe(shape?.group);
  // A group goes to the edge of the scene and keeps its layout.
  expect(shape?.x).toBe(0);
  expect(text?.x).toBeGreaterThan(300);

  await page.keyboard.press("Escape");
  const inside = await editor.at((text?.x ?? 0) + 20, (text?.y ?? 0) + 20);
  await page.mouse.click(inside.x, inside.y);
  await expect(page.getByRole("heading", { name: "2 elements selected" })).toBeVisible();
  await page.keyboard.press("Control+c");
  await page.keyboard.press("Control+v");
  expect((await editor.saved()).items).toHaveLength(4);
  await page.keyboard.press("Delete");
  expect((await editor.saved()).items).toHaveLength(2);
  // Without the group, a click selects only one.
  await page.mouse.click(inside.x, inside.y);
  await page.getByRole("button", { name: "Ungroup" }).click();
  await page.keyboard.press("Escape");
  await page.mouse.click(inside.x, inside.y);
  await expect(page.getByRole("heading", { name: "Text" })).toBeVisible();
});

test("changes settings and shows the result at once", async ({ editor }) => {
  await editor.add("Text");
  await editor.field("Text").fill("Finale <b>");
  await expect(editor.items.first()).toContainText("Finale <b>");
  await editor.field("Size").fill("120");
  await editor.field("Colour").fill("#ff0000");
  await expect(editor.items.first().locator("p")).toHaveCSS("color", "rgb(255, 0, 0)");
  await expect(editor.items.first().locator("p")).toHaveCSS("font-size", "120px");
  expect((await editor.item()).props).toEqual({ text: "Finale <b>", size: 120, color: "#ff0000" });
  await editor.field("Default value: Size").click();
  await expect(editor.items.first().locator("p")).toHaveCSS("font-size", "64px");
  // Only for the shadow, which is off.
  await expect(editor.field("Shadow colour")).toHaveCount(0);
  await editor.field("Shadow").check();
  await expect(editor.field("Shadow colour")).toBeVisible();
});

test("changes at once a setting that different elements share", async ({ editor, page }) => {
  await editor.add("Shape");
  await editor.add("Text");
  await page.keyboard.press("Control+a");
  await expect(page.getByRole("heading", { name: "2 elements selected" })).toBeVisible();
  // Each has a colour, and only one has a slant.
  await expect(editor.field("Slant")).toHaveCount(0);
  await editor.field("Colour").fill("#ff0000");
  const { items } = await editor.saved();
  // The one shown first keeps its own opacity.
  for (const { props } of items) expect(props.color).toMatch(/^#ff0000/);
});

test("orders, hides, locks and renames in the layers", async ({ editor, page }) => {
  await editor.add("Shape");
  await editor.add("Text");
  await page.getByRole("tab", { name: "Layers" }).click();
  const rows = page.locator(".left li");
  await expect(rows).toHaveText(["Text", "Shape"]);
  const from = await rows.nth(1).boundingBox();
  const to = await rows.nth(0).boundingBox();
  await page.mouse.move((from?.x ?? 0) + 30, (from?.y ?? 0) + 16);
  await page.mouse.down();
  await page.mouse.move((to?.x ?? 0) + 30, (to?.y ?? 0) + 2, { steps: 4 });
  await page.mouse.up();
  await expect(rows).toHaveText(["Shape", "Text"]);
  expect((await editor.saved()).items.map(({ element }) => element)).toEqual(["text", "shape"]);

  await rows.nth(0).getByRole("button", { name: "Shape", exact: true }).dblclick();
  await page.keyboard.type("Background");
  await page.keyboard.press("Enter");
  await expect(rows.nth(0)).toHaveText("Background");
  await rows.nth(0).hover();
  await page.getByRole("button", { name: "Hide: Background" }).click();
  // It fades away.
  await expect(editor.items.filter({ visible: true })).toHaveCount(1);
  await expect(editor.items.filter({ visible: true })).toHaveText(/Text/);
  await rows.nth(1).hover();
  await page.getByRole("button", { name: "Lock: Text" }).click();
  const at = await editor.at(960, 540);
  await page.mouse.click(at.x, at.y);
  await expect(page.getByRole("heading", { name: "Overlay" })).toBeVisible();
});

for (const width of [1280, 800]) {
  test(`the menu goes to the name of the overlay, on a page of ${width} pixels`, async ({
    editor,
    page,
  }) => {
    await page.setViewportSize({ width, height: 800 });
    await editor.add("Text");
    await page.getByRole("button", { name: "Overlay", exact: true }).click();
    await page.getByRole("button", { name: "Rename" }).click();
    await expect(page.getByLabel("Name", { exact: true })).toBeFocused();
    // The old name is selected: typing replaces it.
    await page.keyboard.type("Final");
    expect((await editor.saved()).name).toBe("Final");
    await expect(page.getByLabel("Overlays").locator("option:checked")).toHaveText("Final");
  });
}

test("a picture is kept, and follows the scene in its file", async ({ editor, page }) => {
  await editor.add("Picture");
  const buffer = Buffer.from(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFBQIAX8jx0gAAAABJRU5ErkJggg==",
    "base64",
  );
  const png = { name: "logo.png", mimeType: "image/png", buffer };
  await page.locator("aside.right input[type=file]").setInputFiles(png);
  await expect(editor.items.first().locator("img")).toHaveJSProperty("naturalWidth", 1);
  await editor.saved();

  await page.getByRole("button", { name: "Overlay", exact: true }).click();
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Export" }).click();
  const file = await (await download).path();
  await page.getByRole("button", { name: "Overlay", exact: true }).click();
  await page.locator(".menu").getByRole("button", { name: "Delete" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Delete" }).click();
  await expect(page.getByText("No overlay yet")).toBeVisible();

  await page.locator("input[type=file]").setInputFiles(file);
  await expect(editor.items.first().locator("img")).toHaveJSProperty("naturalWidth", 1);

  await page.locator("input[accept*=json]").setInputFiles({
    name: "other.json",
    mimeType: "application/json",
    buffer: Buffer.from("{}"),
  });
  await expect(page.getByRole("alert")).toContainText("This file is not an overlay.");
});

test("an element that fails or whose plugin is absent does not stop the others", async ({
  editor,
  page,
}) => {
  await editor.add("Broken");
  await expect(page.getByText("This element has a problem: nothing works")).toBeVisible();
  await editor.add("Text");
  await expect(editor.items.nth(1)).toContainText("Text");
  const scene = await editor.saved();
  scene.items.push({ ...(scene.items[1] as (typeof scene.items)[0]), id: "gone", plugin: "not.there" });
  await editor.baking.call("baking.scenes@1/save", { scene });
  await page.getByRole("tab", { name: "Layers" }).click();
  await page.locator(".left li").first().getByRole("button").first().click();
  await expect(page.getByText("“not.there” is not installed or is turned off.")).toBeVisible();
});

test("gives elements all that the contract promises", async ({ editor, page }) => {
  await editor.add("Full");
  const element = editor.items.first();
  await expect(element.locator("#props")).toHaveText("new goals");
  // Nobody publishes this value: the editor shows the example.
  await expect(element.locator("#count")).toHaveText("42");
  await page.getByRole("button", { name: "Play a goal" }).click();
  await expect(element.locator("#goals")).toHaveText("1");
  await editor.field("Width").fill("300");
  await expect(element.locator("#size")).toHaveText("300x100");
  await editor.field("Saves").check();
  await page.getByRole("button", { name: "Move down" }).first().click();
  await expect(element.locator("#props")).toHaveText("new saves,goals");

  // Saved with the first version, where the label had another name.
  const scene = await editor.saved();
  expect(scene.items[0]?.version).toBe(2);
  Object.assign(scene.items[0] as object, { version: 1, props: { title: "old" } });
  await editor.baking.call("baking.scenes@1/save", { scene });
  await expect(element.locator("#props")).toHaveText("old goals");
  expect(await editor.item()).toMatchObject({ version: 2, props: { label: "old" } });
});

test("asks what to keep when another window saved the scene", async ({ editor, page }) => {
  await editor.add("Text");
  const scene = await editor.saved();
  const other = { ...scene, items: [] };
  const change = () => editor.field("X").fill(String(Math.floor(Math.random() * 100)));
  // Before the editor saves by itself.
  await change();
  await editor.baking.call("baking.scenes@1/save", { scene: other });
  await expect(page.getByRole("alert")).toContainText("also changed in another window");
  await page.getByRole("button", { name: "Keep mine" }).click();
  expect((await editor.saved()).items).toHaveLength(1);
  // Before the editor saves by itself.
  await change();
  await editor.baking.call("baking.scenes@1/save", { scene: other });
  await page.getByRole("button", { name: "Take the other" }).click();
  expect((await editor.saved()).items).toHaveLength(0);
});

test("lists the elements by plugin", async ({ page, editor }) => {
  const palette = page.locator(".palette");
  const basics = palette.getByRole("region", { name: "Basics" });
  await expect(basics.getByRole("button", { name: "Shape" })).toBeVisible();
  await expect(basics.getByRole("button", { name: "Ball speed" })).toHaveCount(0);
  // The name of the plugin, then its element.
  const other = palette.getByRole("region", { name: "Ball speed" });
  await expect(other.getByRole("button", { name: "Ball speed" })).toHaveCount(2);

  const heading = basics.getByRole("button", { name: "Basics" });
  await heading.click();
  await expect(heading).toHaveAttribute("aria-expanded", "false");
  await expect(basics.getByRole("button", { name: "Shape" })).toHaveCount(0);
  // A search looks everywhere.
  await palette.getByRole("searchbox").fill("shape");
  await expect(basics.getByRole("button", { name: "Shape" })).toBeVisible();
  await expect(palette.getByRole("region")).toHaveCount(1);
  await editor.add("Shape");
  await expect(editor.items).toHaveCount(1);
});

test("keeps the same preview while a scene changes", async ({ page, editor }) => {
  await editor.add("Shape");
  await editor.saved();
  let loads = 0;
  page.on("framenavigated", () => loads++);
  await editor.drag([960, 540], [700, 400]);
  await editor.field("X").fill("100");
  await editor.saved();
  await editor.add("Text");
  await expect(editor.items).toHaveCount(2);
  expect(loads).toBe(0);
});

test("layers hold elements and decide when they are shown", async ({ page, editor }) => {
  await editor.add("Shape");
  await editor.add("Text");
  await page.getByRole("tab", { name: "Layers" }).click();
  await page.getByRole("button", { name: "New layer" }).click();
  const rows = page.locator(".left li[data-id]");
  await expect(rows).toHaveText(["Layer 1", "Text", "Shape"]);
  await page.locator("aside.right").getByLabel("Name").fill("Goals");

  const middle = async (row: number, part = 0.5) => {
    const box = await rows.nth(row).boundingBox();
    if (!box) throw new Error("this row is not shown");
    return { x: box.x + 60, y: box.y + box.height * part };
  };
  const drag = async (row: number, to: { x: number; y: number }) => {
    const from = await middle(row);
    await page.mouse.move(from.x, from.y);
    await page.mouse.down();
    await page.mouse.move(to.x, to.y, { steps: 5 });
    await page.mouse.up();
  };
  // While it moves, the page says where it would go. Escape gives up.
  const [from, into] = [await middle(2), await middle(0, 0.7)];
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(into.x, into.y, { steps: 5 });
  await expect(page.locator(".ghost")).toHaveText(/Shape\s*In “Goals”/);
  await page.keyboard.press("Escape");
  await expect(page.locator(".ghost")).toHaveCount(0);
  await page.mouse.up();
  await expect(rows).toHaveText(["Goals", "Text", "Shape"]);

  await drag(2, await middle(0, 0.7));
  await expect(rows).toHaveText(["Goals", "Shape", "Text"]);
  let scene = await editor.saved();
  const id = scene.layers?.[0]?.id;
  expect(scene.items.map(({ element, layer }) => [element, layer])).toEqual([
    ["text", undefined],
    ["shape", id],
  ]);

  await rows.nth(0).getByRole("button", { name: "Goals", exact: true }).click();
  const visible = page.locator("aside.right").getByRole("combobox", { name: "Visible" });
  await visible.selectOption("At some moments");
  await page.getByLabel("Kick-off").uncheck();
  await page.getByLabel("In play").uncheck();
  // Dimmed at the other moments, as for an element.
  await expect(editor.items.nth(0)).toHaveCSS("opacity", "0.25");
  await expect(editor.items.nth(1)).toHaveCSS("opacity", "1");
  scene = await editor.saved();
  expect(scene.layers?.[0]?.during).toEqual(["goal"]);
  const obs = await page.context().newPage();
  await obs.goto(await editor.baking.pages.address("scene", scene.id));
  // Here, from back to front.
  await expect(obs.locator(".item").nth(0)).toBeVisible();
  await expect(obs.locator(".item").nth(1)).toBeHidden();
  await obs.close();

  await rows.nth(0).hover();
  await page.getByRole("button", { name: "Hide: Goals" }).click();
  await expect(editor.items.filter({ visible: true })).toHaveCount(1);
  await page.keyboard.press("Control+z");
  await expect(editor.items.filter({ visible: true })).toHaveCount(2);

  // New elements go where the user is working.
  await page.getByRole("tab", { name: "Add" }).click();
  await editor.add("Picture");
  await expect(page.getByRole("combobox", { name: "Layer" })).toHaveValue(id as string);
  await page.getByRole("combobox", { name: "Layer" }).selectOption("None");
  await page.getByRole("tab", { name: "Layers" }).click();
  await expect(rows).toHaveText(["Picture", "Goals", "Shape", "Text"]);

  await rows.nth(1).getByRole("button", { name: "Goals", exact: true }).click();
  await page.getByRole("button", { name: "Delete the layer, keep its elements" }).click();
  await expect(rows).toHaveText(["Picture", "Shape", "Text"]);
  await page.keyboard.press("Control+z");
  await rows.nth(1).getByRole("button", { name: "Goals", exact: true }).click();
  await page.keyboard.press("Delete");
  await expect(rows).toHaveText(["Picture", "Text"]);
  expect((await editor.saved()).layers).toEqual([]);
});

test("the panel can be made wider, and stays so", async ({ page, editor }) => {
  await editor.add("Shape");
  const edge = page.getByRole("separator", { name: "Width of the panel" });
  const panel = page.locator("aside.left");
  const width = async () => (await panel.boundingBox())?.width ?? 0;
  const usual = await width();
  const box = await edge.boundingBox();
  if (!box) throw new Error("the edge is not shown");
  await page.mouse.move(box.x + 4, box.y + 100);
  await page.mouse.down();
  await page.mouse.move(box.x + 104, box.y + 100, { steps: 4 });
  await page.mouse.up();
  expect(await width()).toBe(usual + 100);
  await page.reload();
  await expect.poll(width).toBe(usual + 100);
  await edge.focus();
  await page.keyboard.press("ArrowLeft");
  expect(await width()).toBe(usual + 84);
  await edge.dblclick();
  expect(await width()).toBe(usual);
});
