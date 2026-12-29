/** Which part of the scene is on screen, and how large. */

import type { Baking } from "@bakingcore/sdk";
import { PAGE } from "../shared/scene.ts";
import { fit } from "../shared/fit.ts";
import type { Point } from "./geometry.ts";
import { language } from "./language.ts";

const SMALLEST = 0.05;
const LARGEST = 8;

export class View {
  zoom = $state(1);
  x = $state(0);
  y = $state(0);
  width = $state(0);
  height = $state(0);
  /** Follows the size of the window until the user zooms or moves. */
  fitted = $state(true);

  constructor(private readonly options = { margin: 32, largest: 1 }) {}

  toScene(point: Point): Point {
    return { x: (point.x - this.x) / this.zoom, y: (point.y - this.y) / this.zoom };
  }

  toScreen(point: Point): Point {
    return { x: point.x * this.zoom + this.x, y: point.y * this.zoom + this.y };
  }

  fit(scene: { width: number; height: number }): void {
    if (this.width === 0 || this.height === 0) return;
    const { zoom, x, y } = fit(scene, this, this.options);
    this.zoom = Math.max(SMALLEST, zoom);
    this.x = x;
    this.y = y;
    this.fitted = true;
  }

  /** Zooms without moving what is under a point of the screen. */
  zoomBy(factor: number, at: Point = { x: this.width / 2, y: this.height / 2 }): void {
    const zoom = Math.min(LARGEST, Math.max(SMALLEST, this.zoom * factor));
    this.x = at.x - ((at.x - this.x) * zoom) / this.zoom;
    this.y = at.y - ((at.y - this.y) * zoom) / this.zoom;
    this.zoom = zoom;
    this.fitted = false;
  }

  panBy(x: number, y: number): void {
    this.x += x;
    this.y += y;
    this.fitted = false;
  }
}

/** The page that OBS opens, waiting for the editor to say what to show. */
export async function previewAddress(baking: Baking, scene: string): Promise<string> {
  const url = new URL(await baking.pages.address(PAGE, scene));
  const query = new URLSearchParams({ language });
  return `${url.pathname}?${query}${url.hash}&preview`;
}
