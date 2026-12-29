import { expect, test } from "vitest";
import { byPlugin } from "../src/editor/groups.ts";
import type { Offer } from "../src/stage/stage.ts";

const offer = (plugin: string, id: string, pluginName?: string): Offer => ({
  plugin,
  ...(pluginName && { pluginName }),
  pluginVersion: "1.0.0",
  baseUrl: "/",
  entry: { id, title: id, module: "e.js", size: { width: 1, height: 1 } },
});

test("elements are listed by plugin, its own first", () => {
  const offers = [
    offer("z.stats", "a", "Stats"),
    offer("b.boost", "a", "Boost"),
    offer("me", "text", "Editor"),
    offer("z.stats", "b", "Stats"),
    offer("c.old", "a"),
  ];
  const groups = byPlugin(offers, "me");
  expect(groups.map(({ name }) => name)).toEqual(["Editor", "Boost", "c.old", "Stats"]);
  expect(groups[3]?.offers.map(({ entry }) => entry.id)).toEqual(["a", "b"]);
});
