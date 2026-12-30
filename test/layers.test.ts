import { expect, test } from "vitest";
import * as layers from "../src/editor/layers.ts";
import { isNow, shownItems, type Item, type Layer, type Scene } from "../src/shared/scene.ts";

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

/** From back to front, such as `a X(b c) d Y()`. */
const read = (one: Scene) =>
  layers
    .rowsOf(one)
    .map(({ layer, items }) => {
      const names = items.map(({ id }) => id).join(" ");
      return layer ? `${layer.name}(${names})` : names;
    })
    .join(" ");
const set = (text: string) => new Set(text);
const X = { id: "x", name: "X" };
const Y = { id: "y", name: "Y" };
const full = scene([item("a"), item("b", "x"), item("c", "x"), item("d"), item("e", "y")], [X, Y]);

test("items are dropped in layers, next to them and out of them", () => {
  expect(read(full)).toBe("a X(b c) d Y(e)");
  const drop = (ids: string, id: string, where: layers.Target["where"]) =>
    read(layers.dropItems(full, set(ids), { id, where }));
  expect(drop("a", "x", "into")).toBe("X(b c a) d Y(e)");
  expect(drop("a", "b", "front")).toBe("X(b a c) d Y(e)");
  expect(drop("ad", "b", "behind")).toBe("X(a d b c) Y(e)");
  expect(drop("b", "x", "front")).toBe("a X(c) b d Y(e)");
  expect(drop("b", "x", "behind")).toBe("a b X(c) d Y(e)");
  expect(drop("be", "d", "behind")).toBe("a X(c) b e d Y()");
  expect(drop("bc", "x", "into")).toBe("a X(b c) d Y(e)");
  expect(drop("bc", "x", "front")).toBe("a b c d Y(e) X()");
  const empty = scene([item("a"), item("b")], [X]);
  expect(read(layers.dropItems(empty, set("a"), { id: "x", where: "into" }))).toBe("b X(a)");
});

test("layers move as a whole, and never into another one", () => {
  const drop = (id: string, to: string, where: layers.Target["where"]) =>
    read(layers.dropLayer(full, id, { id: to, where }));
  expect(drop("x", "e", "front")).toBe("a d Y(e) X(b c)");
  expect(drop("y", "c", "behind")).toBe("a Y(e) X(b c) d");
  expect(drop("x", "b", "front")).toBe(read(full));

  expect(read(layers.reorder(full, set("bc"), "forward"))).toBe("a d X(b c) Y(e)");
  expect(read(layers.reorder(full, set("b"), "front"))).toBe("a X(c b) d Y(e)");
  expect(read(layers.reorder(full, set("a"), "forward"))).toBe("X(b c) a d Y(e)");
});

test("a layer is chosen, copied and removed", () => {
  expect(read(layers.setLayer(full, set("bd"), "y"))).toBe("a X(c) Y(e b d)");
  expect(read(layers.setLayer(full, set("be"), undefined))).toBe("a X(c) b d e Y()");
  expect(layers.setLayer(full, set("b"), "x")).toBe(full);

  const { scene: copied, id } = layers.duplicateLayer(full, "x", "Z");
  expect(layers.rowsOf(copied).map((row) => row.layer?.name)).toEqual([undefined, "X", "Z", undefined, "Y"]);
  expect(layers.itemsOf(copied, id)).toHaveLength(2);

  const removed = layers.removeLayer(full, "x");
  expect(read(removed)).toBe("a b c d Y(e)");
  expect(removed.items[1]).not.toHaveProperty("layer");
});

test("what is added joins the items of its layer", () => {
  const added = { ...full, items: [...full.items, item("f", "x"), item("g", "gone")] };
  const next = layers.gather(added);
  expect(read(next)).toBe("a X(b c f) d Y(e) g");
  expect(next.items.at(-1)).not.toHaveProperty("layer");
});

test("an item is for the viewer of its layer, and moves like it", () => {
  const motion = { in: "left", out: "fade", duration: 300 } as const;
  const own = { ...motion, in: "zoom" } as const;
  const shown = shownItems(
    scene(
      [
        item("a", "x"),
        item("b", "x", { viewer: "player", motion: own }),
        item("c", "x", { viewer: "spectator" }),
      ],
      [{ id: "x", name: "X", viewer: "player", motion }],
    ),
  );
  const seen = (viewer: "player" | "spectator") =>
    shown.filter((one) => isNow(one, { moment: "goal", viewer })).map(({ id }) => id);
  expect(seen("player")).toEqual(["a", "b"]);
  // Nobody is both.
  expect(seen("spectator")).toEqual([]);
  expect(shown.map((one) => one.motion?.in)).toEqual(["left", "zoom", "left"]);
});
