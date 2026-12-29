/** What a scene is, as saved and as exchanged between the parts of the plugin. */

export const ELEMENTS = "baking.overlay-editor@1/elements";
export const TEMPLATES = "baking.overlay-editor@1/templates";
export const SCENES = "baking.scenes@1";
/** The page of `baking.json` that shows scenes. Each scene has its own address. */
export const PAGE = "scene";

export const moments = ["menu", "countdown", "playing", "goal", "replay", "ended"] as const;
export type Moment = (typeof moments)[number];

/** The settings of an element, and the version of it that they are for. */
export interface Saved {
  version: number;
  props: Record<string, unknown>;
}

export const elementKey = (plugin: string, element: string): string => `${plugin}/${element}`;

export interface Item extends Saved {
  id: string;
  /** The plugin that offers the element, and its `id` there. */
  plugin: string;
  element: string;
  /** The variant that shows it, as `plugin/element`. The element itself if absent. */
  variant?: string;
  /** The settings of each variant that was chosen once. */
  variants?: Record<string, Saved>;
  /** Given by the user. */
  name?: string;
  x: number;
  y: number;
  width: number;
  height: number;
  /** In degrees, around the centre. */
  rotation?: number;
  opacity?: number;
  hidden?: boolean;
  locked?: boolean;
  /** Items with the same group are selected together. */
  group?: string;
  /** The layer that holds it. The items of a layer follow each other in the scene. */
  layer?: string;
  /** When to show it. Always if absent. */
  during?: Moment[];
}

/** Holds items that are shown, hidden and locked together. */
export interface Layer {
  id: string;
  name: string;
  hidden?: boolean;
  locked?: boolean;
  /** When to show its items, among the moments of each one. Always if absent. */
  during?: Moment[];
}

export interface Scene {
  id: string;
  name: string;
  width: number;
  height: number;
  backdrop?: string;
  /** From back to front. */
  items: Item[];
  /** From the oldest to the newest: their order in the scene is that of their items. */
  layers?: Layer[];
}

/** The items as they must be shown, once their layers had their say. */
export function shownItems({ items, layers = [] }: Scene): Item[] {
  if (layers.length === 0) return items;
  const byId = new Map(layers.map((layer) => [layer.id, layer]));
  return items.map((item) => {
    const layer = item.layer === undefined ? undefined : byId.get(item.layer);
    if (!layer || !(layer.hidden || layer.locked || layer.during)) return item;
    const { during } = layer;
    const both = (item.during ?? during)?.filter((moment) => !during || during.includes(moment));
    return {
      ...item,
      ...((layer.hidden || item.hidden) && { hidden: true }),
      ...((layer.locked || item.locked) && { locked: true }),
      ...(both && { during: both }),
    };
  });
}

export interface SceneSummary {
  id: string;
  name: string;
  width: number;
  height: number;
  revision: number;
}

export interface Picture {
  type: string;
  data: string;
}

/** How the settings of an item refer to a picture kept by the plugin. */
const PICTURE = "picture:";

export const pictureRef = (id: string): string => PICTURE + id;

export function pictureId(value: unknown): string | undefined {
  if (typeof value !== "string" || !value.startsWith(PICTURE)) return undefined;
  const id = value.slice(PICTURE.length);
  return /^[0-9a-f]{64}$/.test(id) ? id : undefined;
}

/** Every picture a scene needs. */
export function picturesOf(scene: Scene): Set<string> {
  const saved = scene.items.flatMap((item) => [item, ...Object.values(item.variants ?? {})]);
  const values = [scene.backdrop, ...saved.flatMap(({ props }) => Object.values(props))];
  return new Set(values.map(pictureId).filter((id) => id !== undefined));
}

export function newId(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(8));
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
}
