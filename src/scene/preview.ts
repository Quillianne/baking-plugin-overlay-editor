/** What the editor and the frame that draws its scene tell each other. */

import type { Settings } from "@bakingcore/overlay-elements";
import type { Moment, Now, Scene, Viewer } from "../shared/scene.ts";
import type { Status } from "../stage/stage.ts";

/** Follow the game, or show one moment of an invented match. */
export type PreviewSource = "game" | Moment;

export type ToFrame =
  | { type: "show"; scene: Scene }
  | { type: "source"; source: PreviewSource; viewer: Viewer }
  /** What is selected can be seen even when it is not its moment. */
  | { type: "select"; items: string[] }
  /** Goes through a goal, its replay and the kick-off, then stays in play. */
  | { type: "goal"; viewer: Viewer };

export type FromFrame =
  | { type: "hello" }
  /** The moment of the match that is shown, and who sees it. */
  | { type: "now"; now: Now }
  /** The goal that the editor asked for is over. */
  | { type: "played" }
  | { type: "status"; item: string; status: Status }
  | { type: "definition"; element: string; version: number; settings: Settings }
  | { type: "migrated"; item: string; element: string; version: number; props: Record<string, unknown> };
