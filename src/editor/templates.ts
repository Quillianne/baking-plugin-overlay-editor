/** Overlays that plugins offer. A chosen one becomes a scene like the others. */

import type { TemplateEntry, Text } from "@bakingcore/overlay-elements";
import type { Baking, ExtensionEntry } from "@bakingcore/sdk";
import type { Scene } from "../shared/scene.ts";
import { readScene } from "./exchange.ts";
import { inLanguage } from "./language.ts";

export type TemplateOffer = ExtensionEntry<TemplateEntry>;

/**
 * Unlike in saved scenes, names and settings can be written in several
 * languages: no setting has a value that looks like it.
 */
const isTranslated = (value: unknown): value is Text =>
  typeof value === "object" && value !== null && "en" in value;

const inOne = <T extends object>(values: T): T =>
  Object.fromEntries(
    Object.entries(values).map(([key, value]) => [
      key,
      isTranslated(value) ? inLanguage(value) : value,
    ]),
  ) as T;

export function inOneLanguage(scene: Scene): Scene {
  return {
    ...scene,
    items: scene.items.map((item) => inOne({ ...item, props: inOne(item.props) })),
    ...(scene.layers && { layers: scene.layers.map(inOne) }),
  };
}

export async function readTemplate(
  baking: Baking,
  { baseUrl, entry }: TemplateOffer,
): Promise<Scene> {
  const answer = await fetch(baseUrl + entry.scene);
  if (!answer.ok) throw new Error(`${entry.scene}: ${answer.status}`);
  const scene = await readScene(baking, await answer.text());
  return { ...inOneLanguage(scene), name: inLanguage(entry.title) };
}
