/** Moving, resizing and turning items. Lengths are in pixels of the scene. */

import type { Item } from "../shared/scene.ts";

export interface Point {
  x: number;
  y: number;
}
export interface Box extends Point {
  width: number;
  height: number;
}
type Placed = Pick<Item, "x" | "y" | "width" | "height" | "rotation">;

export const SMALLEST = 4;

const radians = (degrees: number) => (degrees * Math.PI) / 180;

export function turn({ x, y }: Point, degrees: number): Point {
  const cos = Math.cos(radians(degrees));
  const sin = Math.sin(radians(degrees));
  return { x: x * cos - y * sin, y: x * sin + y * cos };
}

export const centre = (box: Box): Point => ({
  x: box.x + box.width / 2,
  y: box.y + box.height / 2,
});

/** Half a pixel is enough for sharp edges, and keeps the numbers readable. */
export const tidy = (value: number): number => Math.round(value * 100) / 100;

/** From 0 included to 360 excluded. */
export const tidyAngle = (degrees: number): number => tidy(((degrees % 360) + 360) % 360) % 360;

export function corners(item: Placed): Point[] {
  const middle = centre(item);
  return [
    [-1, -1],
    [1, -1],
    [1, 1],
    [-1, 1],
  ].map(([x = 0, y = 0]) => {
    const corner = turn({ x: (x * item.width) / 2, y: (y * item.height) / 2 }, item.rotation ?? 0);
    return { x: middle.x + corner.x, y: middle.y + corner.y };
  });
}

/** The smallest upright box around items, or nothing without items. */
export function boundsOf(items: Placed[]): Box | undefined {
  if (items.length === 0) return undefined;
  const points = items.flatMap(corners);
  const x = Math.min(...points.map((point) => point.x));
  const y = Math.min(...points.map((point) => point.y));
  return {
    x,
    y,
    width: Math.max(...points.map((point) => point.x)) - x,
    height: Math.max(...points.map((point) => point.y)) - y,
  };
}

export function contains(item: Placed, point: Point): boolean {
  const middle = centre(item);
  const local = turn({ x: point.x - middle.x, y: point.y - middle.y }, -(item.rotation ?? 0));
  return Math.abs(local.x) <= item.width / 2 && Math.abs(local.y) <= item.height / 2;
}

export const overlaps = (a: Box, b: Box): boolean =>
  a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;

// Snapping

/** A line shown to explain why something stopped there. */
export interface Guide {
  axis: "x" | "y";
  at: number;
  from: number;
  to: number;
}

interface Target {
  at: number;
  from: number;
  to: number;
}

const START = { x: "x", y: "y" } as const;
const LENGTH = { x: "width", y: "height" } as const;
const OTHER = { x: "y", y: "x" } as const;

function targets(axis: "x" | "y", around: Box[]): Target[] {
  const other = OTHER[axis];
  return around.flatMap((box) => {
    const start = box[START[axis]];
    const length = box[LENGTH[axis]];
    const from = box[START[other]];
    const to = from + box[LENGTH[other]];
    return [start, start + length / 2, start + length].map((at) => ({ at, from, to }));
  });
}

function closest(
  edges: number[],
  among: Target[],
  reach: number,
): { shift: number; at: number } | undefined {
  let best: { shift: number; at: number } | undefined;
  for (const { at } of among) {
    for (const edge of edges) {
      const shift = at - edge;
      if (Math.abs(shift) <= reach && (!best || Math.abs(shift) < Math.abs(best.shift))) {
        best = { shift, at };
      }
    }
  }
  return best;
}

function guide(axis: "x" | "y", at: number, box: Box, among: Target[]): Guide {
  const other = OTHER[axis];
  const near = among.filter((target) => Math.abs(target.at - at) < 0.01);
  const from = box[START[other]];
  return {
    axis,
    at,
    from: Math.min(from, ...near.map((target) => target.from)),
    to: Math.max(from + box[LENGTH[other]], ...near.map((target) => target.to)),
  };
}

/** Brings a box being moved to the closest edges and centres around it. */
export function snapMove(box: Box, around: Box[], reach: number): { by: Point; guides: Guide[] } {
  const by = { x: 0, y: 0 };
  const found: { axis: "x" | "y"; at: number; among: Target[] }[] = [];
  for (const axis of ["x", "y"] as const) {
    const start = box[START[axis]];
    const length = box[LENGTH[axis]];
    const among = targets(axis, around);
    const best = closest([start, start + length / 2, start + length], among, reach);
    if (best) {
      by[axis] = best.shift;
      found.push({ axis, at: best.at, among });
    }
  }
  const moved = { ...box, x: box.x + by.x, y: box.y + by.y };
  return { by, guides: found.map(({ axis, at, among }) => guide(axis, at, moved, among)) };
}

// Resizing

/** Which side is pulled: -1 for left or top, 1 for right or bottom, 0 for none. */
export interface Handle {
  x: -1 | 0 | 1;
  y: -1 | 0 | 1;
}

export interface ResizeOptions {
  keepRatio: boolean;
  /** The centre stays in place instead of the opposite side. */
  fromCentre: boolean;
}

/** The item once one of its handles was pulled by some distance. */
export function resize(
  item: Placed,
  handle: Handle,
  pulled: Point,
  { keepRatio, fromCentre }: ResizeOptions,
): Box {
  const rotation = item.rotation ?? 0;
  const local = turn(pulled, -rotation);
  const factor = fromCentre ? 2 : 1;
  let width = Math.max(SMALLEST, item.width + handle.x * local.x * factor);
  let height = Math.max(SMALLEST, item.height + handle.y * local.y * factor);
  if (keepRatio) {
    const byWidth = width / item.width;
    const byHeight = height / item.height;
    const least = SMALLEST / Math.min(item.width, item.height);
    const scale = Math.max(
      least,
      !handle.x ? byHeight : !handle.y ? byWidth : Math.max(byWidth, byHeight),
    );
    width = item.width * scale;
    height = item.height * scale;
  }
  const shift = fromCentre
    ? { x: 0, y: 0 }
    : turn(
        {
          x: (handle.x * (width - item.width)) / 2,
          y: (handle.y * (height - item.height)) / 2,
        },
        rotation,
      );
  const middle = centre(item);
  return {
    x: middle.x + shift.x - width / 2,
    y: middle.y + shift.y - height / 2,
    width,
    height,
  };
}

/** Changes how far a handle is pulled so that the side lands on something. */
export function snapPull(
  box: Box,
  handle: Handle,
  pulled: Point,
  around: Box[],
  reach: number,
): { pulled: Point; guides: Guide[] } {
  const next = { ...pulled };
  const found: { axis: "x" | "y"; at: number; among: Target[] }[] = [];
  for (const axis of ["x", "y"] as const) {
    const side = handle[axis];
    if (side === 0) continue;
    const start = box[START[axis]];
    const edge = (side === 1 ? start + box[LENGTH[axis]] : start) + pulled[axis];
    const among = targets(axis, around);
    const best = closest([edge], among, reach);
    if (best) {
      next[axis] += best.shift;
      found.push({ axis, at: best.at, among });
    }
  }
  return { pulled: next, guides: found.map(({ axis, at, among }) => guide(axis, at, box, among)) };
}

/** Places an item of a selection when the box around the selection changes. */
export function follow<T extends Placed>(item: T, from: Box, to: Box): T {
  const x = to.width / from.width;
  const y = to.height / from.height;
  const middle = centre(item);
  const width = Math.max(1, item.width * x);
  const height = Math.max(1, item.height * y);
  return {
    ...item,
    x: tidy(to.x + (middle.x - from.x) * x - width / 2),
    y: tidy(to.y + (middle.y - from.y) * y - height / 2),
    width: tidy(width),
    height: tidy(height),
  };
}

/** Turns an item around a point, which may be the centre of a selection. */
export function rotateAround<T extends Placed>(item: T, pivot: Point, degrees: number): T {
  const middle = centre(item);
  const next = turn({ x: middle.x - pivot.x, y: middle.y - pivot.y }, degrees);
  return {
    ...item,
    x: tidy(pivot.x + next.x - item.width / 2),
    y: tidy(pivot.y + next.y - item.height / 2),
    rotation: tidyAngle((item.rotation ?? 0) + degrees),
  };
}

// Alignment

export type Side = "left" | "centre" | "right" | "top" | "middle" | "bottom";

/** How far to move a box so that it is aligned inside another one. */
export function alignBy(box: Box, inside: Box, side: Side): Point {
  switch (side) {
    case "left":
      return { x: inside.x - box.x, y: 0 };
    case "right":
      return { x: inside.x + inside.width - box.x - box.width, y: 0 };
    case "centre":
      return { x: centre(inside).x - centre(box).x, y: 0 };
    case "top":
      return { x: 0, y: inside.y - box.y };
    case "bottom":
      return { x: 0, y: inside.y + inside.height - box.y - box.height };
    case "middle":
      return { x: 0, y: centre(inside).y - centre(box).y };
  }
}

/** How far to move each box so that the gaps between them are equal. */
export function distributeBy(boxes: Box[], axis: "x" | "y"): number[] {
  const length = LENGTH[axis];
  const order = boxes.map((_, index) => index);
  order.sort((a, b) => (boxes[a] as Box)[axis] - (boxes[b] as Box)[axis]);
  const sorted = order.map((index) => boxes[index] as Box);
  const first = sorted[0];
  if (!first || sorted.length < 3) return boxes.map(() => 0);
  const end = Math.max(...sorted.map((box) => box[axis] + box[length]));
  const filled = sorted.reduce((sum, box) => sum + box[length], 0);
  const gap = (end - first[axis] - filled) / (sorted.length - 1);
  const by = boxes.map(() => 0);
  let position = first[axis];
  for (const [rank, box] of sorted.entries()) {
    by[order[rank] as number] = position - box[axis];
    position += box[length] + gap;
  }
  return by;
}
