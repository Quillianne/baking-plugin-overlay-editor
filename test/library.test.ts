import { expect, test } from "vitest";
import { Library, type Storage } from "../src/logic/library.ts";
import { pictureRef, type Scene, type SceneSummary } from "../src/shared/scene.ts";

function memory(): Storage & { content: Map<string, string> } {
  const content = new Map<string, string>();
  return {
    content,
    get: async (key) => JSON.parse(content.get(key) ?? "null"),
    set: async (key, value) => void content.set(key, JSON.stringify(value)),
    delete: async (key) => content.delete(key),
    keys: async (prefix = "") => [...content.keys()].filter((key) => key.startsWith(prefix)),
  };
}

const scene = (id: string, more: Partial<Scene> = {}): Scene => ({
  id,
  name: id,
  width: 1920,
  height: 1080,
  items: [],
  ...more,
});

test("scenes come back after a restart, in order", async () => {
  const storage = memory();
  let list: SceneSummary[] = [];
  const library = await Library.open(storage, async (next) => void (list = next));
  await library.save(scene("b"));
  await library.save(scene("a"));
  expect(await library.save(scene("b", { name: "Match" }))).toEqual({ revision: 2 });
  expect(list.map(({ id, name, revision }) => [id, name, revision])).toEqual([
    ["b", "Match", 2],
    ["a", "a", 1],
  ]);
  const again = await Library.open(storage, async () => {});
  expect(again.list()).toEqual(list);
  await again.remove("b");
  expect((await Library.open(storage, async () => {})).list().map(({ id }) => id)).toEqual(["a"]);
  expect(() => again.read("b")).toThrow("does not exist");
});

test("two editors cannot erase each other's work", async () => {
  const library = await Library.open(memory(), async () => {});
  const { revision } = await library.save(scene("a"));
  const outcomes = await Promise.allSettled([
    library.save(scene("a", { name: "first" }), revision),
    library.save(scene("a", { name: "second" }), revision),
  ]);
  expect(outcomes.map(({ status }) => status)).toEqual(["fulfilled", "rejected"]);
  expect(library.read("a").scene.name).toBe("first");
});

test("pictures stay as long as a scene uses them", async () => {
  const storage = memory();
  const library = await Library.open(storage, async () => {});
  const kept = await library.addPicture({ type: "image/png", data: "AAAA" });
  const lost = await library.addPicture({ type: "image/png", data: "BBBB" });
  expect(await library.addPicture({ type: "image/png", data: "AAAA" })).toEqual(kept);
  const item = {
    id: "i", plugin: "p.q", element: "e", version: 1, x: 0, y: 0, width: 1, height: 1,
    props: { logo: pictureRef(kept.id) },
  };
  await library.save(scene("a", { items: [item] }));
  expect((await library.picture(lost.id)).data).toBe("BBBB");
  const again = await Library.open(storage, async () => {});
  expect((await again.picture(kept.id)).data).toBe("AAAA");
  await expect(again.picture(lost.id)).rejects.toThrow("does not exist");
});
