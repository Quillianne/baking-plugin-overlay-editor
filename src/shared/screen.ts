/** What fills the stream around the matches: the user decides, and plugins can ask. */

import type { Moment } from "./scene.ts";

/** What can be shown in place of the match. */
export const covers = ["waiting", "paused"] as const;
export type Cover = (typeof covers)[number];

export const modes = ["auto", "waiting", "paused", "match"] as const;
export type Mode = (typeof modes)[number];

export interface Screen {
  /** Chosen by the user. It wins over what plugins ask, unless it is `auto`. */
  mode: Mode;
  /** What a plugin asks for. */
  asked: Cover | null;
  /** When the countdown ends, in milliseconds since 1970. */
  until: number | null;
}

export const NO_SCREEN: Screen = { mode: "auto", asked: null, until: null };

/** A plugin never covers a match in progress: only the user can. */
export function momentWith({ mode, asked }: Screen, match: Moment): Moment {
  if (mode === "waiting" || mode === "paused") return mode;
  return mode === "auto" && asked && match === "menu" ? asked : match;
}
