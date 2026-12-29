import { expect, test } from "vitest";
import { shownItems, type Item, type Layer, type Scene } from "../src/shared/scene.ts";

const item = (id: string, layer?: string, more: Partial<Item> = {}): Item => ({
  id, plugin: "p.q", element: "e", version: 1, x: 0, y: 0, width: 10, height: 10, props: {},
  ...(layer && { layer }), ...more,
});
const scene = (items: Item[], layers?: Layer[]): Scene => ({
  id: "s", name: "S", width: 100, height: 100, items, ...(layers && { layers }),
});

test("an item is shown when its layer is too", () => {
  const old = scene([item("a", undefined, { during: ["goal"] })]);
  expect(shownItems(old)).toBe(old.items);

  const items = [
    item("a", "x", { during: ["goal", "menu"] }),
    item("b", "x"),
    item("c", "y", { during: ["goal"] }),
    item("d", "gone"),
  ];
  const shown = shownItems(
    scene(items, [
      { id: "x", name: "X", during: ["playing", "goal"] },
      { id: "y", name: "Y", hidden: true, locked: true },
    ]),
  );
  expect(shown[0]).toMatchObject({ during: ["goal"] });
  expect(shown[1]).toMatchObject({ during: ["playing", "goal"] });
  expect(shown[2]).toMatchObject({ hidden: true, locked: true, during: ["goal"] });
  expect(shown[3]).toBe(items[3]);
});
