/**
 * Changes to the layers of a scene. The items of a layer always follow each
 * other in the scene, so a layer is somewhere only when it holds something: the
 * empty ones are listed in front.
 */

import { newId, type Item, type Layer, type Scene } from "../shared/scene.ts";
import { copies, edit, pick, remove, shift, type Direction } from "./items.ts";

type Ids = ReadonlySet<string>;

/** A line of the list: a layer with its items, or an item that is in none. */
export interface Row {
  id: string;
  layer?: Layer;
  /** From back to front. */
  items: Item[];
}

/** Where something is dropped, compared to an item or to a layer. */
export interface Target {
  id: string;
  /** `into` is for layers: in front of what they hold. */
  where: "front" | "behind" | "into";
}

export const layerOf = ({ layers = [] }: Scene, id: string | undefined): Layer | undefined =>
  id === undefined ? undefined : layers.find((layer) => layer.id === id);

export const itemsOf = ({ items }: Scene, layer: string): Item[] =>
  items.filter((item) => item.layer === layer);

/** From back to front. */
export function rowsOf(scene: Scene): Row[] {
  const rows = new Map<string, Row>();
  for (const item of scene.items) {
    const layer = layerOf(scene, item.layer);
    const id = layer?.id ?? item.id;
    const row = rows.get(id);
    if (row) row.items.push(item);
    else rows.set(id, { id, ...(layer && { layer }), items: [item] });
  }
  const empty = (scene.layers ?? []).filter(({ id }) => !rows.has(id));
  return [...rows.values(), ...empty.map((layer) => ({ id: layer.id, layer, items: [] }))];
}

const withRows = (scene: Scene, rows: Row[]): Scene => ({
  ...scene,
  items: rows.flatMap(({ items }) => items),
});

/** Brings the items of each layer together, after a change that ignored them. */
export function gather(scene: Scene): Scene {
  if (!scene.layers?.length && scene.items.every(({ layer }) => layer === undefined)) return scene;
  const { items } = withRows(scene, rowsOf(scene));
  return {
    ...scene,
    // Items pasted from another scene come with a layer that is not here.
    items: items.map((item) =>
      item.layer === undefined || layerOf(scene, item.layer) ? item : putIn(item, undefined),
    ),
  };
}

function putIn({ layer: _, ...item }: Item, layer: string | undefined): Item {
  return layer === undefined ? item : { ...item, layer };
}

export function addLayer(scene: Scene, name: string): { scene: Scene; id: string } {
  const layer: Layer = { id: newId(), name };
  return { scene: { ...scene, layers: [...(scene.layers ?? []), layer] }, id: layer.id };
}

export const editLayer = (scene: Scene, id: string, change: Partial<Layer>): Scene => ({
  ...scene,
  layers: (scene.layers ?? []).map((layer) => (layer.id === id ? { ...layer, ...change } : layer)),
});

/** What it holds stays in the scene, at the same place. */
export const removeLayer = (scene: Scene, id: string): Scene => ({
  ...scene,
  layers: (scene.layers ?? []).filter((layer) => layer.id !== id),
  items: scene.items.map((item) => (item.layer === id ? putIn(item, undefined) : item)),
});

/** The copy is just in front of the original. */
export function duplicateLayer(
  scene: Scene,
  id: string,
  name: string,
): { scene: Scene; id: string } {
  const original = layerOf(scene, id);
  if (!original) return { scene, id };
  const layer: Layer = { ...structuredClone(original), id: newId(), name };
  const rows = rowsOf(scene);
  const place = rows.findIndex((row) => row.id === id);
  const items = copies(itemsOf(scene, id), 0).map((item) => putIn(item, layer.id));
  const next = withRows(scene, rows.toSpliced(place + 1, 0, { id: layer.id, layer, items }));
  return { scene: { ...next, layers: [...(scene.layers ?? []), layer] }, id: layer.id };
}

/** Moves items among those of their layer, and layers that are wholly selected. */
export function reorder(scene: Scene, ids: Ids, direction: Direction): Scene {
  const whole = ({ items }: Row) => items.length > 0 && items.every(({ id }) => ids.has(id));
  const rows = rowsOf(scene).map((row) =>
    whole(row) ? row : { ...row, items: shift(row.items, ({ id }) => ids.has(id), direction) },
  );
  return withRows(scene, shift(rows, whole, direction));
}

/** Drops items, which join the layer of the item they are dropped next to. */
export function dropItems(scene: Scene, ids: Ids, target: Target): Scene {
  const { items } = scene;
  const onLayer = layerOf(scene, target.id);
  const layer =
    target.where === "into"
      ? onLayer?.id
      : onLayer
        ? undefined
        : layerOf(scene, items.find(({ id }) => id === target.id)?.layer)?.id;
  const place = placeOf(scene, target);
  const kept = (list: Item[]) => remove(list, ids);
  const moved = pick(items, ids).map((item) => (item.layer === layer ? item : putIn(item, layer)));
  return {
    ...scene,
    items: [...kept(items.slice(0, place)), ...moved, ...kept(items.slice(place))],
  };
}

/** Layers are never inside another one. */
export function dropLayer(scene: Scene, id: string, target: Target): Scene {
  const near = scene.items.find((item) => item.id === target.id)?.layer;
  const beside = { ...target, id: layerOf(scene, near)?.id ?? target.id };
  const ids = new Set(itemsOf(scene, id).map((item) => item.id));
  if (beside.id === id || ids.size === 0) return scene;
  const place = placeOf(scene, beside);
  const { items } = scene;
  return {
    ...scene,
    items: [
      ...remove(items.slice(0, place), ids),
      ...pick(items, ids),
      ...remove(items.slice(place), ids),
    ],
  };
}

/** How many items are behind the place where something is dropped. */
function placeOf({ items }: Scene, { id, where }: Target): number {
  const at = (item: Item) => item.id === id || item.layer === id;
  const last = items.findLastIndex(at);
  // An empty layer is in front of everything.
  if (last < 0) return items.length;
  return where === "behind" ? items.findIndex(at) : last + 1;
}

/** Puts items in a layer, or out of theirs and just in front of it. */
export function setLayer(scene: Scene, ids: Ids, layer: string | undefined): Scene {
  const moved = new Set(
    pick(scene.items, ids)
      .filter((item) => layerOf(scene, item.layer)?.id !== layer)
      .map(({ id }) => id),
  );
  if (moved.size === 0) return scene;
  if (layer !== undefined) return dropItems(scene, moved, { id: layer, where: "into" });
  const rows = rowsOf(scene).flatMap((row): Row[] => {
    const out = pick(row.items, moved);
    const freed = edit(out, moved, (item) => putIn(item, undefined));
    return [{ ...row, items: remove(row.items, moved) }, { id: "", items: freed }];
  });
  return withRows(scene, rows);
}
