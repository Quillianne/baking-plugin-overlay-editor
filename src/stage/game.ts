/** Where elements get the state of the game: the real one, or an example. */

import type { Baking, GameEvent, GameState, Match, Stop } from "@bakingcore/sdk";
import type { Moment, Viewer } from "../shared/scene.ts";

export interface Game {
  onState(listener: (state: GameState) => void, maxRate: number): Stop;
  onEvent(listener: (event: GameEvent) => void): Stop;
}

const DEFAULT_RATE = 30;

/** Any number of listeners behind one subscription, which ends with the last. */
class Shared<T> {
  readonly #listeners = new Set<(value: T) => void>();
  #last: { value: T } | undefined;
  #stop: Stop | undefined;

  constructor(
    private readonly start: (listener: (value: T) => void) => Stop,
    /** Gives the last value to those who come later. */
    private readonly replays: boolean,
  ) {}

  add(listener: (value: T) => void): Stop {
    this.#listeners.add(listener);
    if (!this.#stop) {
      this.#stop = this.start((value) => {
        if (this.replays) this.#last = { value };
        for (const each of [...this.#listeners]) each(value);
      });
    } else if (this.#last) {
      const { value } = this.#last;
      queueMicrotask(() => this.#listeners.has(listener) && listener(value));
    }
    return () => {
      if (this.#listeners.delete(listener) && this.#listeners.size === 0) {
        this.#stop?.();
        this.#stop = undefined;
        this.#last = undefined;
      }
    };
  }
}

export class RealGame implements Game {
  readonly #states = new Map<number, Shared<GameState>>();
  readonly #events: Shared<GameEvent>;

  constructor(private readonly baking: Pick<Baking, "game">) {
    this.#events = new Shared((listener) => baking.game.onEvent(listener), false);
  }

  onState(listener: (state: GameState) => void, maxRate: number): Stop {
    let shared = this.#states.get(maxRate);
    if (!shared) {
      shared = new Shared((each) => this.baking.game.onState(each, { maxRate }), true);
      this.#states.set(maxRate, shared);
    }
    return shared.add(listener);
  }

  onEvent(listener: (event: GameEvent) => void): Stop {
    return this.#events.add(listener);
  }
}

/** Goes from one game to another without the elements knowing. */
export class SwitchableGame implements Game {
  readonly #links = new Set<{ connect: () => Stop; stop: Stop }>();

  constructor(private current: Game) {}

  use(game: Game): void {
    if (game === this.current) return;
    this.current = game;
    for (const link of this.#links) {
      link.stop();
      link.stop = link.connect();
    }
  }

  onState(listener: (state: GameState) => void, maxRate: number): Stop {
    return this.#link(() => this.current.onState(listener, maxRate));
  }

  onEvent(listener: (event: GameEvent) => void): Stop {
    return this.#link(() => this.current.onEvent(listener));
  }

  #link(connect: () => Stop): Stop {
    const link = { connect, stop: connect() };
    this.#links.add(link);
    return () => {
      if (this.#links.delete(link)) link.stop();
    };
  }
}

export function rateOf(options: { maxRate?: number } | undefined): number {
  const rate = options?.maxRate ?? DEFAULT_RATE;
  return Number.isFinite(rate) && rate > 0 ? Math.min(rate, 120) : DEFAULT_RATE;
}

/** As the game numbers them: freeplay, custom training and its editor, freeplay with friends. */
const TRAINING = new Set([9, 20, 21, 73]);

/** Whether someone trains, rather than plays a match. */
export function isFreeplay({ playlist, guid, savedReplay, players }: Match): boolean {
  if (savedReplay) return false;
  if (playlist !== null && playlist !== 0) return TRAINING.has(playlist);
  // The game did not say: only training has a single player, and no online match.
  return guid === null && players.length === 1;
}

/** Who sees the match, or `undefined` as long as nothing tells. */
export function viewerOf({ match }: GameState): Viewer | undefined {
  // Alone, nothing tells a player from a camera.
  if (match && isFreeplay(match)) return "player";
  return !match || match.perspective === "unknown" ? undefined : match.perspective;
}

/** The moment of the match a state belongs to, for items shown only in some. */
export function momentOf({ match }: GameState): Moment {
  if (match && isFreeplay(match)) return "freeplay";
  switch (match?.phase) {
    case undefined:
      return "menu";
    case "waiting":
    case "countdown":
      return "countdown";
    case "playing":
      return "playing";
    case "goal":
      return "goal";
    case "goalReplay":
      return "replay";
    case "ended":
    case "podium":
      return "ended";
  }
}
