/** What the editor and the frame that draws its scene tell each other. */

import type { Settings } from "@bakingcore/overlay-elements";
import type { Moment, Scene } from "../shared/scene.ts";
import type { Status } from "../stage/stage.ts";

/** Follow the game, or show one moment of an invented match. */
export type PreviewSource = "game" | Moment;

export type ToFrame =
  | { type: "show"; scene: Scene }
  | { type: "source"; source: PreviewSource }
  | { type: "goal" };

export type FromFrame =
  | { type: "hello" }
  | { type: "status"; item: string; status: Status }
  | { type: "definition"; element: string; version: number; settings: Settings }
  | { type: "migrated"; item: string; element: string; version: number; props: Record<string, unknown> };
