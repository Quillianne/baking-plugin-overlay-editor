/**
 * Variants are other versions of an element, each a complete element with its
 * own module. An item says which one shows it, and keeps the settings of each,
 * so that it goes back to the element itself when a variant is gone.
 */

import type { ElementEntry, Settings } from "@bakingcore/overlay-elements";
import { elementKey, type Item, type Saved } from "./scene.ts";
import { fits } from "./settings.ts";

/** What is known of an element that a plugin offers. */
interface Offered {
  plugin: string;
  entry: Pick<ElementEntry, "id" | "variantOf">;
}

interface Definition {
  version: number;
  settings: Settings;
}

/** `undefined` for an element whose module was not loaded yet. */
export type DefinitionOf = (key: string) => Definition | undefined;

export const keyOf = (item: Item): string => elementKey(item.plugin, item.element);
export const offerKey = ({ plugin, entry }: Offered): string => elementKey(plugin, entry.id);

/** Settings kept for an element that was never seen, whatever its version. */
export const UNKNOWN = 0;

/** What shows an item: the chosen variant or, without its plugin, the element itself. */
export function shownBy(
  item: Item,
  offered: { has(key: string): boolean },
): Saved & { key: string } {
  const own = keyOf(item);
  const chosen = item.variant;
  const saved = chosen === undefined ? undefined : item.variants?.[chosen];
  if (chosen === undefined || !saved) return { key: own, version: item.version, props: item.props };
  // When both are gone, it waits for the one that was chosen.
  if (!offered.has(chosen) && offered.has(own)) {
    return { key: own, version: item.version, props: item.props };
  }
  return { key: chosen, ...saved };
}

/** Every element an item has settings for. */
export function savedBy(item: Item): (Saved & { key: string })[] {
  const { version, props, variants = {} } = item;
  return [
    { key: keyOf(item), version, props },
    ...Object.entries(variants).map(([key, saved]) => ({ key, ...saved })),
  ];
}

/** Replaces the settings kept for one element. */
export function withSaved(item: Item, key: string, saved: Saved): Item {
  if (key === keyOf(item)) return { ...item, ...saved };
  if (!item.variants?.[key]) return item;
  return { ...item, variants: { ...item.variants, [key]: saved } };
}

/**
 * Tells which offers are a choice on another element rather than elements of
 * their own. A variant whose original is absent is an element like the others.
 */
export function variantsAmong<O extends Offered>(offers: readonly O[]): Map<O, string> {
  const originals = new Set(
    offers.filter(({ entry }) => entry.variantOf === undefined).map(offerKey),
  );
  return new Map(
    offers.flatMap((offer): [O, string][] => {
      const { variantOf } = offer.entry;
      return variantOf !== undefined && originals.has(variantOf) ? [[offer, variantOf]] : [];
    }),
  );
}

/** The original first, then its variants. */
export function familyOf<O extends Offered>(original: string, offers: readonly O[]): O[] {
  const found = offers.filter(
    (offer) => offerKey(offer) === original || offer.entry.variantOf === original,
  );
  return found.sort(
    (a, b) => Number(offerKey(b) === original) - Number(offerKey(a) === original),
  );
}

/**
 * An item placed as a variant belongs to the original, even when it is absent:
 * the scene has nothing to change on the day it comes.
 */
export function asVariant(item: Item, original: string | undefined): Item {
  const key = keyOf(item);
  if (original === undefined || original === key || item.variant !== undefined) return item;
  const at = original.indexOf("/");
  const { version, props, variants } = item;
  return {
    ...item,
    plugin: original.slice(0, at),
    element: original.slice(at + 1),
    version: UNKNOWN,
    props,
    variant: key,
    variants: { ...variants, [key]: { version, props } },
  };
}

/** Shows an item with another member of its family. What they share is kept. */
export function wear(
  item: Item,
  key: string,
  offered: { has(key: string): boolean },
  definitionOf: DefinitionOf,
): Item {
  if (key === keyOf(item)) {
    const { variant: _, ...rest } = item;
    return rest;
  }
  if (item.variants?.[key]) return { ...item, variant: key };
  const definition = definitionOf(key);
  const settings = definition?.settings ?? {};
  const { props } = shownBy(item, offered);
  const shared = Object.entries(props).filter(([name, value]) => {
    const setting = Object.hasOwn(settings, name) ? settings[name] : undefined;
    return setting && fits(setting, value);
  });
  const saved = { version: definition?.version ?? UNKNOWN, props: Object.fromEntries(shared) };
  return { ...item, variant: key, variants: { ...item.variants, [key]: saved } };
}

/**
 * Changes a setting of what shows the item, and of the others that have the same
 * one. Those not known yet get it too: a value they do not expect is ignored.
 */
export function withProp(
  item: Item,
  name: string,
  value: unknown,
  offered: { has(key: string): boolean },
  definitionOf: DefinitionOf,
): Item {
  const shown = shownBy(item, offered).key;
  return savedBy(item).reduce((next, { key, version, props }) => {
    const settings = definitionOf(key)?.settings;
    const setting = settings && Object.hasOwn(settings, name) ? settings[name] : undefined;
    if (key !== shown && settings && !(setting && fits(setting, value))) return next;
    return withSaved(next, key, { version, props: { ...props, [name]: value } });
  }, item);
}
