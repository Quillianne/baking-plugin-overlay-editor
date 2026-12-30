/** The screen shown around the matches, its countdown, and their keys on a Stream Deck. */

import { modes, NO_SCREEN, type Mode, type Screen } from "../shared/screen.ts";

export type Key = Mode | "countdown";

interface Look {
  title: string | { en: string; fr: string };
  subtitle?: { en: string; fr: string };
  lit?: boolean;
}

const TITLES: Record<Key, { en: string; fr: string }> = {
  auto: { en: "Automatic", fr: "Automatique" },
  waiting: { en: "Waiting", fr: "Attente" },
  paused: { en: "Break", fr: "Pause" },
  match: { en: "Match", fr: "Match" },
  countdown: { en: "Countdown", fr: "Compte à rebours" },
};

/** What the key starts, until another duration was chosen. */
const USUAL = 5 * 60_000;

export class Screens {
  /** Not kept: a screen forgotten the day before would hide the next match. */
  #screen = NO_SCREEN;
  #lasts = USUAL;
  #tick: ReturnType<typeof setTimeout> | undefined;

  constructor(
    private readonly publish: {
      screen(screen: Screen): Promise<unknown>;
      keys(keys: Record<Key, Look>): Promise<unknown>;
    },
  ) {}

  start(): Promise<void> {
    return this.#change({});
  }

  choose(mode: Mode): Promise<void> {
    return this.#change({ mode });
  }

  ask(asked: Screen["asked"]): Promise<void> {
    return this.#change({ asked });
  }

  count(until: number | null): Promise<void> {
    const left = until === null ? 0 : until - Date.now();
    if (left > 0) this.#lasts = left;
    return this.#change({ until });
  }

  press(key: Key): Promise<void> {
    if (key !== "countdown") return this.choose(key);
    return this.count(this.#left > 0 ? null : Date.now() + this.#lasts);
  }

  /** In seconds. */
  get #left(): number {
    const { until } = this.#screen;
    return until === null ? 0 : Math.max(0, Math.ceil((until - Date.now()) / 1000));
  }

  async #change(change: Partial<Screen>): Promise<void> {
    this.#screen = { ...this.#screen, ...change };
    await this.publish.screen(this.#screen);
    await this.#showKeys();
  }

  async #showKeys(): Promise<void> {
    clearTimeout(this.#tick);
    const left = this.#left;
    if (left > 0) {
      // Just after the second changes.
      const next = ((this.#screen.until ?? 0) - Date.now()) % 1000;
      this.#tick = setTimeout(() => void this.#showKeys(), next + 5);
    }
    const looks = modes.map((mode) => [mode, { title: TITLES[mode], lit: mode === this.#screen.mode }]);
    const seconds = String(left % 60).padStart(2, "0");
    const countdown: Look =
      left > 0
        ? { title: `${Math.floor(left / 60)}:${seconds}`, subtitle: TITLES.countdown, lit: true }
        : { title: TITLES.countdown };
    await this.publish.keys({ ...Object.fromEntries(looks), countdown });
  }
}
