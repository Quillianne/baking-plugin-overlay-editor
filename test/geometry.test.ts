import { expect, test } from "vitest";
import {
  boundsOf,
  contains,
  distributeBy,
  follow,
  resize,
  rotateAround,
  snapMove,
  snapPull,
  corners,
  tidyAngle,
} from "../src/editor/geometry.ts";

const free = { keepRatio: false, fromCentre: false };
const box = { x: 100, y: 100, width: 200, height: 100 };

test("the opposite corner stays in place, even when the item is turned", () => {
  for (const rotation of [0, 30, 90, 200]) {
    const item = { ...box, rotation };
    // Bottom right corner pulled: the top left one must not move.
    const next = { ...resize(item, { x: 1, y: 1 }, { x: 37, y: -12 }, free), rotation };
    expect(corners(next)[0]?.x).toBeCloseTo(corners(item)[0]?.x as number);
    expect(corners(next)[0]?.y).toBeCloseTo(corners(item)[0]?.y as number);
    // And the pulled corner follows the mouse.
    expect(corners(next)[2]?.x).toBeCloseTo((corners(item)[2]?.x as number) + 37);
    expect(corners(next)[2]?.y).toBeCloseTo((corners(item)[2]?.y as number) - 12);
  }
});

test("proportions and centre can be kept", () => {
  const next = resize(box, { x: 1, y: 1 }, { x: 100, y: 0 }, { keepRatio: true, fromCentre: false });
  expect(next).toEqual({ x: 100, y: 100, width: 300, height: 150 });
  const side = resize(box, { x: 0, y: 1 }, { x: 0, y: 50 }, { keepRatio: true, fromCentre: false });
  expect(side).toEqual({ x: 50, y: 100, width: 300, height: 150 });
  expect(resize(box, { x: -1, y: 0 }, { x: -10, y: 5 }, { keepRatio: false, fromCentre: true })).toEqual(
    { x: 90, y: 100, width: 220, height: 100 },
  );
});

test("an item cannot be turned inside out", () => {
  const next = resize(box, { x: 1, y: 1 }, { x: -900, y: -900 }, free);
  expect([next.x, next.y, next.width, next.height]).toEqual([100, 100, 4, 4]);
  const ratio = resize(box, { x: 1, y: 1 }, { x: -900, y: -900 }, { keepRatio: true, fromCentre: false });
  expect(ratio.width / ratio.height).toBeCloseTo(2);
});

test("a click is tested on the turned shape", () => {
  const item = { ...box, rotation: 90 };
  expect(contains(item, { x: 200, y: 60 })).toBe(true);
  expect(contains(item, { x: 110, y: 150 })).toBe(false);
  expect(boundsOf([item])?.width).toBeCloseTo(100);
});

test("snaps to the closest line and says why", () => {
  const scene = { x: 0, y: 0, width: 1920, height: 1080 };
  const { by, guides } = snapMove({ x: 857, y: 300, width: 200, height: 100 }, [scene], 6);
  expect(by).toEqual({ x: 3, y: 0 });
  expect(guides).toEqual([{ axis: "x", at: 960, from: 0, to: 1080 }]);
  expect(snapMove({ x: 850, y: 300, width: 200, height: 100 }, [scene], 6).guides).toEqual([]);
  expect(snapPull(box, { x: 1, y: 0 }, { x: 656, y: 9 }, [scene], 6).pulled).toEqual({ x: 660, y: 9 });
});

test("a selection grows and turns as one", () => {
  const from = { x: 0, y: 0, width: 100, height: 100 };
  const item = { x: 50, y: 50, width: 50, height: 50 };
  expect(follow(item, from, { x: 10, y: 0, width: 200, height: 200 })).toEqual({
    x: 110, y: 100, width: 100, height: 100,
  });
  const turned = rotateAround(item, { x: 50, y: 50 }, 90);
  expect(turned).toEqual({ x: 0, y: 50, width: 50, height: 50, rotation: 90 });
  expect(tidyAngle(-90)).toBe(270);
  expect(tidyAngle(359.999)).toBe(0);
});

test("gaps become equal", () => {
  const at = (x: number, width: number) => ({ x, y: 0, width, height: 1 });
  expect(distributeBy([at(90, 10), at(0, 10), at(15, 20)], "x")).toEqual([0, 0, 25]);
  expect(distributeBy([at(0, 10), at(50, 10)], "x")).toEqual([0, 0]);
});
