/** Changes to the list of items of a scene. Each one returns a new list. */

import { newId, type Item } from "../shared/scene.ts";
import { alignBy, boundsOf, distributeBy, tidy, type Box, type Side } from "./geometry.ts";

type Ids = ReadonlySet<string>;

export const pick = (items: Item[], ids: Ids): Item[] => items.filter(({ id }) => ids.has(id));

export const edit = (items: Item[], ids: Ids, change: (item: Item) => Item): Item[] =>
  items.map((item) => (ids.has(item.id) ? change(item) : item));

export const remove = (items: Item[], ids: Ids): Item[] =>
  items.filter(({ id }) => !ids.has(id));

export const moveBy = (items: Item[], ids: Ids, x: number, y: number): Item[] =>
  edit(items, ids, (item) => ({ ...item, x: tidy(item.x + x), y: tidy(item.y + y) }));

/** Adds the other members of the groups that are partly selected. */
export function withGroups(items: Item[], ids: Ids): Set<string> {
  const groups = new Set(pick(items, ids).flatMap(({ group }) => group ?? []));
  const all = items.filter(({ id, group }) => ids.has(id) || (group && groups.has(group)));
  return new Set(all.map(({ id }) => id));
}

/** Independent copies, whose groups are not those of the originals. */
export function copies(originals: Item[], shift: number): Item[] {
  const groups = new Map<string, string>();
  return originals.map((original) => {
    const copy = { ...structuredClone(original), id: newId() };
    copy.x = tidy(copy.x + shift);
    copy.y = tidy(copy.y + shift);
    if (copy.group) {
      const group = groups.get(copy.group) ?? newId();
      groups.set(copy.group, group);
      copy.group = group;
    }
    return copy;
  });
}

export type Direction = "front" | "forward" | "backward" | "back";

export function reorder(items: Item[], ids: Ids, direction: Direction): Item[] {
  const moved = pick(items, ids);
  const others = remove(items, ids);
  if (direction === "front") return [...others, ...moved];
  if (direction === "back") return [...moved, ...others];
  const next = [...items];
  // Starts from the side they go to, so that they keep their own order.
  const forward = direction === "forward";
  const indexes = [...next.keys()];
  for (const index of forward ? indexes.reverse() : indexes) {
    const target = forward ? index + 1 : index - 1;
    const [item, other] = [next[index], next[target]];
    if (item && other && ids.has(item.id) && !ids.has(other.id)) {
      next[index] = other;
      next[target] = item;
    }
  }
  return next;
}

/** Puts items just before another one in the list, or at the end. */
export function moveBefore(items: Item[], ids: Ids, before: string | undefined): Item[] {
  if (before !== undefined && ids.has(before)) return items;
  const others = remove(items, ids);
  const place = others.findIndex(({ id }) => id === before);
  return others.toSpliced(place < 0 ? others.length : place, 0, ...pick(items, ids));
}

/** What moves as one: a group, or an item on its own. */
function units(items: Item[], ids: Ids): { ids: Set<string>; box: Box }[] {
  const found = new Map<string, Item[]>();
  for (const item of pick(items, ids)) {
    const key = item.group ?? item.id;
    found.set(key, [...(found.get(key) ?? []), item]);
  }
  return [...found.values()].map((members) => ({
    ids: new Set(members.map(({ id }) => id)),
    box: boundsOf(members) as Box,
  }));
}

/** A single item or group is aligned with the scene, several with each other. */
export function align(items: Item[], ids: Ids, side: Side, scene: Box): Item[] {
  const parts = units(items, ids);
  const inside = parts.length > 1 ? boundsOf(pick(items, ids)) : scene;
  if (!inside) return items;
  return parts.reduce((next, part) => {
    const { x, y } = alignBy(part.box, inside, side);
    return moveBy(next, part.ids, x, y);
  }, items);
}

export function distribute(items: Item[], ids: Ids, axis: "x" | "y"): Item[] {
  const parts = units(items, ids);
  const by = distributeBy(
    parts.map(({ box }) => box),
    axis,
  );
  return parts.reduce((next, part, index) => {
    const shift = by[index] ?? 0;
    return moveBy(next, part.ids, axis === "x" ? shift : 0, axis === "y" ? shift : 0);
  }, items);
}

export function group(items: Item[], ids: Ids): Item[] {
  const name = newId();
  return edit(items, ids, (item) => ({ ...item, group: name }));
}

export const ungroup = (items: Item[], ids: Ids): Item[] =>
  edit(items, ids, ({ group: _, ...item }) => item);
