/** The list of elements, by the plugin that offers them. */

import type { Offer } from "../stage/stage.ts";

export interface OfferGroup {
  plugin: string;
  /** What the user calls the plugin. */
  name: string;
  offers: Offer[];
}

/** The elements of `own` come first, then the other plugins by name. */
export function byPlugin(offers: readonly Offer[], own: string): OfferGroup[] {
  const groups = new Map<string, OfferGroup>();
  for (const offer of offers) {
    const { plugin, pluginName } = offer;
    const group = groups.get(plugin);
    if (group) group.offers.push(offer);
    else groups.set(plugin, { plugin, name: pluginName ?? plugin, offers: [offer] });
  }
  return [...groups.values()].sort(
    (a, b) =>
      Number(b.plugin === own) - Number(a.plugin === own) || a.name.localeCompare(b.name),
  );
}
