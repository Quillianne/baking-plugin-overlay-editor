import { expect, test } from "vitest";
import { History } from "../src/editor/history.ts";
import { align, copies, distribute, group, shift, withGroups, type Direction } from "../src/editor/items.ts";
import type { Item } from "../src/shared/scene.ts";

const item = (id: string, more: Partial<Item> = {}): Item => ({
  id, plugin: "p.q", element: "e", version: 1, x: 0, y: 0, width: 10, height: 10, props: {}, ...more,
});
const names = (items: Item[]) => items.map(({ id }) => id).join("");
const set = (text: string) => new Set(text);
const items = [..."abcd"].map((id) => item(id));

test("changes the order", () => {
  const order = (ids: string, direction: Direction) =>
    names(shift(items, ({ id }) => ids.includes(id), direction));
  expect(order("ab", "forward")).toBe("cabd");
  expect(order("cd", "forward")).toBe("abcd");
  expect(order("bd", "backward")).toBe("badc");
  expect(order("ac", "front")).toBe("bdac");
  expect(order("bd", "back")).toBe("bdac");
});

test("groups are selected, copied and aligned as one", () => {
  const grouped = group(items, set("ab"));
  expect(withGroups(grouped, set("a"))).toEqual(set("ab"));
  const copied = copies(grouped.slice(0, 2), 5);
  expect(copied[0]?.group).toBe(copied[1]?.group);
  expect(copied[0]?.group).not.toBe(grouped[0]?.group);
  expect(copied[0]?.x).toBe(5);

  const scene = { x: 0, y: 0, width: 100, height: 100 };
  const pair = [item("a", { group: "g" }), item("b", { group: "g", x: 20 })];
  expect(align(pair, set("ab"), "right", scene).map(({ x }) => x)).toEqual([70, 90]);
  const apart = [item("a"), item("b", { x: 20 })];
  expect(align(apart, set("ab"), "right", scene).map(({ x }) => x)).toEqual([20, 20]);
  const three = [item("a"), item("b", { x: 12 }), item("c", { x: 50 })];
  expect(distribute(three, set("abc"), "x").map(({ x }) => x)).toEqual([0, 25, 50]);
});

test("typing is undone in one go, and a new change forgets what was undone", () => {
  let now = 0;
  const history = new History<string>(() => now);
  history.add("", "text");
  now = 500;
  history.add("a", "text");
  now = 5000;
  history.add("ab", "text");
  expect(history.undo("abc")).toBe("ab");
  expect(history.undo("ab")).toBe("");
  expect(history.undo("")).toBeUndefined();
  expect(history.redo("")).toBe("ab");
  history.add("ab");
  expect(history.canRedo).toBe(false);
});
