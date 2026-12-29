import { expect, test } from "vitest";
import { choice, choices, color, number, toggle } from "@bakingcore/overlay-elements";
import { complete, isShown, migrate, shared, translate } from "../src/shared/settings.ts";

const settings = {
  tint: color("#ffffff"),
  size: number(10, { min: 1, max: 20 }),
  unit: choice("kmh", { kmh: "km/h", mph: "mph" }),
  columns: choices(["goals"], { goals: "Goals", saves: "Saves" }),
};

test("saved values are kept when they fit, and replaced otherwise", () => {
  const saved = { tint: "#11223344", size: 99, unit: "mph", columns: ["saves", "goals"], old: 1 };
  expect(complete(settings, saved)).toEqual({
    tint: "#11223344",
    size: 10,
    unit: "mph",
    columns: ["saves", "goals"],
  });
  for (const wrong of [
    { tint: "red" },
    { size: "12" },
    { size: Number.NaN },
    { unit: "knots" },
    { columns: ["goals", "goals"] },
    { columns: ["demos"] },
  ]) {
    expect(complete(settings, wrong)).toEqual(complete(settings, {}));
  }
});

test("old values are converted without touching the originals", () => {
  const definition = {
    version: 3,
    migrate: (values: Record<string, unknown>, from: number) => {
      values.from = from;
      return values;
    },
  };
  const saved = { a: 1 };
  expect(migrate(definition, saved, 1)).toEqual({ a: 1, from: 1 });
  expect(saved).toEqual({ a: 1 });
  expect(migrate(definition, saved, 3)).toBe(saved);
  expect(migrate(definition, saved, 4)).toBe(saved);
});

test("a setting can depend on others", () => {
  const logo = toggle(true, { when: { unit: ["mph", "knots"], size: 10 } });
  expect(isShown(logo, { unit: "mph", size: 10 })).toBe(true);
  expect(isShown(logo, { unit: "kmh", size: 10 })).toBe(false);
  expect(isShown(toggle(true), {})).toBe(true);
});

test("texts follow the language, with English for the others", () => {
  const text = { en: "Colour", fr: "Couleur" };
  expect(translate(text, "fr-CA")).toBe("Couleur");
  expect(translate(text, "de")).toBe("Colour");
  expect(translate("Boost", "fr")).toBe("Boost");
});

test("finds the settings that different elements have in common", () => {
  const theme = choice("a", { a: "A", b: "B" }, { label: "Theme" });
  const one = { theme, size: number(12), tint: color("#ffffff"), only: toggle(true) };
  const other = {
    // Another default and another place are still the same setting.
    theme: { ...theme, default: "b", group: "Style" },
    size: number(12, { max: 20 }),
    tint: toggle(false),
  };
  expect(shared([one, other])).toEqual({ theme });
  expect(shared([one])).toEqual(one);
  expect(shared([one, {}])).toEqual({});
  expect(shared([])).toEqual({});
});
