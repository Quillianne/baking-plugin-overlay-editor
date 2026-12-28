import { expect, test } from "vitest";
import { fit } from "../src/shared/fit.ts";

const scene = { width: 1920, height: 1080 };

test("a scene fills the window without being cut", () => {
  expect(fit(scene, scene)).toEqual({ zoom: 1, x: 0, y: 0 });
  expect(fit(scene, { width: 3840, height: 2160 })).toEqual({ zoom: 2, x: 0, y: 0 });
  // A wide screen, then one that is almost square.
  expect(fit(scene, { width: 3440, height: 1440 })).toEqual({ zoom: 4 / 3, x: 440, y: 0 });
  expect(fit(scene, { width: 1280, height: 960 })).toEqual({ zoom: 2 / 3, x: 0, y: 120 });
});

test("the editor leaves room around it", () => {
  const area = { width: 4000, height: 4000 };
  expect(fit(scene, area, { margin: 32, largest: 1 })).toEqual({ zoom: 1, x: 1040, y: 1460 });
});
