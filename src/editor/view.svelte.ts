/** Which part of the scene is on screen, and how large. */

import type { Point } from "./geometry.ts";

const SMALLEST = 0.05;
const LARGEST = 8;
const MARGIN = 32;

export class View {
  zoom = $state(1);
  x = $state(0);
  y = $state(0);
  width = $state(0);
  height = $state(0);
  /** Follows the size of the window until the user zooms or moves. */
  fitted = $state(true);

  toScene(point: Point): Point {
    return { x: (point.x - this.x) / this.zoom, y: (point.y - this.y) / this.zoom };
  }

  toScreen(point: Point): Point {
    return { x: point.x * this.zoom + this.x, y: point.y * this.zoom + this.y };
  }

  fit(scene: { width: number; height: number }): void {
    if (this.width === 0 || this.height === 0) return;
    const zoom = Math.min(
      (this.width - 2 * MARGIN) / scene.width,
      (this.height - 2 * MARGIN) / scene.height,
      1,
    );
    this.zoom = Math.max(SMALLEST, zoom);
    this.x = Math.round((this.width - scene.width * this.zoom) / 2);
    this.y = Math.round((this.height - scene.height * this.zoom) / 2);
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
