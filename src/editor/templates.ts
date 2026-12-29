/** Overlays that plugins offer. A chosen one becomes a scene like the others. */

import type { TemplateEntry, Text } from "@bakingcore/overlay-elements";
import type { Baking, ExtensionEntry } from "@bakingcore/sdk";
import type { Scene } from "../shared/scene.ts";
import { readScene } from "./exchange.ts";
import { inLanguage } from "./language.ts";

export type TemplateOffer = ExtensionEntry<TemplateEntry>;

/** Unlike in saved scenes, names can be written in several languages. */
const named = <T extends { name?: Text }>(one: T) =>
  one.name === undefined ? one : { ...one, name: inLanguage(one.name) };

export async function readTemplate(
  baking: Baking,
  { baseUrl, entry }: TemplateOffer,
): Promise<Scene> {
  const answer = await fetch(baseUrl + entry.scene);
  if (!answer.ok) throw new Error(`${entry.scene}: ${answer.status}`);
  const scene = await readScene(baking, await answer.text());
  return {
    ...scene,
    name: inLanguage(entry.title),
    items: scene.items.map(named),
    ...(scene.layers && { layers: scene.layers.map(named) }),
  };
}
