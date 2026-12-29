import { expect, test } from "vitest";
import { picturesOf, pictureRef, type Item } from "../src/shared/scene.ts";
import {
  UNKNOWN,
  asVariant,
  familyOf,
  offerKey,
  shownBy,
  variantsAmong,
  wear,
  withProp,
  type DefinitionOf,
} from "../src/shared/variants.ts";

const placed: Item = {
  id: "i", plugin: "a", element: "boost", version: 3, x: 5, y: 6, width: 10, height: 20,
  layer: "l", props: { team: "orange", titles: true },
};
const offer = (plugin: string, id: string, variantOf?: string) => ({
  plugin,
  entry: { id, ...(variantOf && { variantOf }) },
});
const teams = {
  type: "choice" as const,
  default: "blue",
  options: [{ value: "blue", label: "" }, { value: "orange", label: "" }],
};
const toggle = { type: "toggle" as const, default: false };
const definitions: Record<string, ReturnType<DefinitionOf>> = {
  "a/boost": { version: 3, settings: { team: teams, titles: toggle } },
  "b/ring": { version: 2, settings: { team: teams, glow: toggle } },
};
const known: DefinitionOf = (key) => definitions[key];
const all = new Set(["a/boost", "b/ring"]);

test("changing appearance keeps the place and the shared settings", () => {
  const worn = wear(placed, "b/ring", all, known);
  expect(worn).toEqual({
    ...placed,
    variant: "b/ring",
    variants: { "b/ring": { version: 2, props: { team: "orange" } } },
  });
  expect(shownBy(worn, all).key).toBe("b/ring");
});

test("each version keeps its own settings, and shared ones change together", () => {
  let item = wear(placed, "b/ring", all, known);
  item = withProp(item, "glow", true, all, known);
  item = withProp(item, "team", "blue", all, known);
  item = wear(item, "a/boost", all, known);
  expect(item.variant).toBeUndefined();
  expect(item.props).toEqual({ team: "blue", titles: true });
  item = withProp(item, "team", "orange", all, known);
  item = wear(item, "b/ring", all, known);
  expect(shownBy(item, all).props).toEqual({ team: "orange", glow: true });
});

test("a value that another version cannot take stays where it is", () => {
  const odd: DefinitionOf = (key) =>
    key === "b/ring" ? { version: 1, settings: { team: toggle } } : definitions[key];
  let item = wear(placed, "b/ring", all, odd);
  expect(shownBy(item, all).props).toEqual({});
  item = withProp(item, "team", true, all, odd);
  expect(item.props.team).toBe("orange");
});

test("the element comes back when the plugin of the variant is gone", () => {
  const item = wear(placed, "b/ring", all, known);
  expect(shownBy(item, new Set(["a/boost"]))).toEqual({
    key: "a/boost", version: 3, props: placed.props,
  });
  // With neither, it waits for the variant.
  expect(shownBy(item, new Set()).key).toBe("b/ring");
});

test("a variant placed without its original joins it later", () => {
  const without = new Set(["b/ring"]);
  const alone: DefinitionOf = (key) => (key === "b/ring" ? definitions[key] : undefined);
  const ring: Item = { ...placed, plugin: "b", element: "ring", version: 2, props: {} };
  let item = asVariant(ring, "a/boost");
  expect(item).toMatchObject({ plugin: "a", element: "boost", version: UNKNOWN });
  expect(shownBy(item, without).key).toBe("b/ring");
  item = withProp(item, "team", "orange", without, alone);
  // The original is installed: nothing changes until the user chooses it.
  expect(shownBy(item, all)).toEqual({ key: "b/ring", version: 2, props: { team: "orange" } });
  expect(shownBy(wear(item, "a/boost", all, known), all).props).toEqual({ team: "orange" });
});

test("a variant is only listed as an element without its original", () => {
  const [boost, ring, other] = [
    offer("a", "boost"), offer("b", "ring", "a/boost"), offer("c", "x", "gone/y"),
  ];
  expect([...variantsAmong([ring, boost, other]).keys()]).toEqual([ring]);
  expect(variantsAmong([ring, other]).size).toBe(0);
  expect(familyOf("a/boost", [ring, boost, other]).map(offerKey)).toEqual(["a/boost", "b/ring"]);
  // A variant of a variant, or of itself, must never disappear from the list.
  const loop = [offer("d", "x", "d/y"), offer("d", "y", "d/x"), offer("d", "z", "d/z")];
  expect(variantsAmong(loop).size).toBe(0);
});

test("the pictures of every version are kept", () => {
  const id = "0".repeat(64);
  const variants = { "b/ring": { version: 1, props: { logo: pictureRef(id) } } };
  const scene = { id: "s", name: "", width: 1, height: 1, items: [{ ...placed, variants }] };
  expect(picturesOf(scene)).toEqual(new Set([id]));
});
