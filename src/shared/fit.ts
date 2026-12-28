/** Where a scene goes in a window that may have another size or another shape. */

interface Size {
  width: number;
  height: number;
}

export interface Placement {
  zoom: number;
  x: number;
  y: number;
}

/** As large as possible, in the middle, without cutting anything. */
export function fit(scene: Size, area: Size, { margin = 0, largest = Infinity } = {}): Placement {
  const zoom = Math.min(
    (area.width - 2 * margin) / scene.width,
    (area.height - 2 * margin) / scene.height,
    largest,
  );
  return {
    zoom,
    x: Math.round((area.width - scene.width * zoom) / 2),
    y: Math.round((area.height - scene.height * zoom) / 2),
  };
}
