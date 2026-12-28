/** What a scene is, as saved and as exchanged between the parts of the plugin. */

export const ELEMENTS = "baking.overlay@1/elements";
export const SCENES = "baking.scenes@1";
/** The page of `baking.json` that shows scenes. Each scene has its own address. */
export const PAGE = "scene";

export const moments = ["menu", "countdown", "playing", "goal", "replay", "ended"] as const;
export type Moment = (typeof moments)[number];

export interface Item {
  id: string;
  /** The plugin that offers the element, and its `id` there. */
  plugin: string;
  element: string;
  /** Version of the settings in `props`. */
  version: number;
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
  /** When to show it. Always if absent. */
  during?: Moment[];
  props: Record<string, unknown>;
}

export interface Scene {
  id: string;
  name: string;
  width: number;
  height: number;
  backdrop?: string;
  /** From back to front. */
  items: Item[];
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
  const values = [scene.backdrop, ...scene.items.flatMap((item) => Object.values(item.props))];
  return new Set(values.map(pictureId).filter((id) => id !== undefined));
}

export function newId(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(8));
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
}
