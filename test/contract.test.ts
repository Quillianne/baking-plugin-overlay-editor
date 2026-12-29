import { expect, expectTypeOf, test } from "vitest";
import {
  choice,
  choices,
  color,
  defineElement,
  image,
  number,
  toggle,
} from "@bakingcore/overlay-elements";

test("shorthands give plain data", () => {
  expect(color("#ffffff", { label: "Colour" })).toEqual({
    type: "color",
    default: "#ffffff",
    label: "Colour",
  });
  expect(choice("mph", { kmh: "km/h", mph: "mph" }, { label: "Unit" })).toEqual({
    type: "choice",
    default: "mph",
    options: [
      { value: "kmh", label: "km/h" },
      { value: "mph", label: "mph" },
    ],
    label: "Unit",
  });
});

test("an element knows the type of its settings", () => {
  const element = defineElement({
    props: {
      tint: color("#ffffff"),
      size: number(12, { min: 1 }),
      bold: toggle(true),
      logo: image(""),
      unit: choice("kmh", { kmh: "km/h", mph: "mph" }),
      columns: choices(["goals"], { goals: "Goals", saves: "Saves" }),
      // Written without a shorthand.
      name: { type: "text", default: "" },
    },
    mount(_root, { props }) {
      expectTypeOf(props.tint).toEqualTypeOf<string>();
      expectTypeOf(props.size).toEqualTypeOf<number>();
      expectTypeOf(props.bold).toEqualTypeOf<boolean>();
      expectTypeOf(props.logo).toEqualTypeOf<string>();
      expectTypeOf(props.unit).toEqualTypeOf<"kmh" | "mph">();
      expectTypeOf(props.columns).toEqualTypeOf<readonly ("goals" | "saves")[]>();
      expectTypeOf(props.name).toEqualTypeOf<string>();
      return { update: (next) => expectTypeOf(next.unit).toEqualTypeOf<"kmh" | "mph">() };
    },
  });
  expect(Object.keys(element.props ?? {})).toHaveLength(7);
});

test("an element may have no settings", () => {
  const element = defineElement({ mount: (root) => void (root.textContent = "Hello") });
  expect(element.props).toBeUndefined();
});

test("wrong declarations are refused", () => {
  // @ts-expect-error `kph` is not an option.
  choice("kph", { kmh: "km/h", mph: "mph" });
  // @ts-expect-error A number is not a colour.
  color(3);
});
