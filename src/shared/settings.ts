/** Turns what a scene saved into what an element expects. */

import type { ElementDefinition, Setting, Settings, Text } from "@bakingcore/overlay-elements";

export function isColor(value: unknown): value is string {
  return typeof value === "string" && /^#([0-9a-f]{6}|[0-9a-f]{8})$/i.test(value);
}

/** Whether a saved value still fits a setting, which may have changed since. */
export function fits(setting: Setting, value: unknown): boolean {
  switch (setting.type) {
    case "color":
      return isColor(value);
    case "text":
    case "image":
    case "font":
      return typeof value === "string";
    case "toggle":
      return typeof value === "boolean";
    case "number":
      return (
        typeof value === "number" &&
        Number.isFinite(value) &&
        value >= (setting.min ?? -Infinity) &&
        value <= (setting.max ?? Infinity)
      );
    case "choice":
      return setting.options.some((option) => option.value === value);
    case "choices":
      return (
        Array.isArray(value) &&
        new Set(value).size === value.length &&
        value.every((one) => setting.options.some((option) => option.value === one))
      );
    default:
      // A type added by a later version of the contract.
      return value !== undefined;
  }
}

/** Every declared setting, with its default where nothing suitable was saved. */
export function complete(
  settings: Settings,
  saved: Record<string, unknown>,
): Record<string, unknown> {
  return Object.fromEntries(
    Object.entries(settings).map(([name, setting]) => {
      const value = saved[name];
      return [name, fits(setting, value) ? value : setting.default];
    }),
  );
}

/** Values saved with another version of an element, brought to the current one. */
export function migrate(
  definition: Pick<ElementDefinition, "version" | "migrate">,
  saved: Record<string, unknown>,
  from: number,
): Record<string, unknown> {
  const current = definition.version ?? 1;
  // Going back to an older plugin: what still fits is kept.
  // At 0, the element was never seen: the values are recent, but of no known version.
  if (from === 0 || from >= current || !definition.migrate) return saved;
  return definition.migrate(structuredClone(saved), from) ?? saved;
}

/** Whether the `when` of a setting is met. */
export function isShown(setting: Setting, values: Record<string, unknown>): boolean {
  return Object.entries(setting.when ?? {}).every(([name, wanted]) =>
    ([wanted].flat() as unknown[]).includes(values[name]),
  );
}

/** Settings of the same meaning: only where they are shown may differ, and their default. */
const meaning = ({ default: _, when: __, group: ___, ...rest }: Setting): string =>
  JSON.stringify(rest);

/** The settings that several elements have in common, as the first one shows them. */
export function shared([first, ...others]: readonly Settings[]): Settings {
  return Object.fromEntries(
    Object.entries(first ?? {}).filter(([name, setting]) =>
      others.every((settings) => {
        const other = Object.hasOwn(settings, name) ? settings[name] : undefined;
        return other && meaning(other) === meaning(setting);
      }),
    ),
  );
}

export function translate(text: Text, language: string): string {
  if (typeof text === "string") return text;
  return text[language] ?? text[language.split("-")[0] ?? ""] ?? text.en;
}
