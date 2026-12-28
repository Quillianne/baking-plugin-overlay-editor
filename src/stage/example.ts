/** An invented match, so that the editor has something to show without a game. */

import type { GameEvent, GameState, Match, Player, PlayerRef, Stop } from "@bakingcore/sdk";
import type { Moment } from "../shared/scene.ts";
import type { Game } from "./game.ts";

const PHASES: Record<Exclude<Moment, "menu">, Match["phase"]> = {
  countdown: "countdown",
  playing: "playing",
  goal: "goal",
  replay: "goalReplay",
  ended: "ended",
};

const NAMES = ["Comet", "Quasar", "Nimbus", "Falcon", "Ember", "Rocketeer"];

function player(index: number, seconds: number): Player {
  const team = index < 3 ? 0 : 1;
  // Goes down while boosting, then up again, out of step with the others.
  const boost = Math.round(50 + 50 * Math.sin(seconds * 0.7 + index * 1.9));
  const speed = Math.round(45 + 38 * Math.sin(seconds * 0.9 + index));
  return {
    shortcut: index + 1,
    id: `Example|${index + 1}|0`,
    name: NAMES[index] ?? "",
    team,
    stats: {
      score: 120 + ((index * 137) % 400),
      goals: [1, 1, 0, 1, 0, 0][index] ?? 0,
      shots: 1 + ((index * 5) % 4),
      assists: [0, 1, 1, 0, 1, 0][index] ?? 0,
      saves: (index * 2) % 3,
      touches: 14 + index * 3,
      carTouches: 4 + index,
      demos: index % 2,
    },
    loadout: [],
    car: {
      value: {
        speed,
        boost,
        boosting: Math.cos(seconds * 0.7 + index * 1.9) < 0,
        onGround: index % 2 === 0,
        onWall: false,
        powersliding: false,
        supersonic: speed >= 79,
        demolished: false,
        demolishedBy: null,
        item: null,
      },
    },
  };
}

export function exampleState(moment: Moment, seconds: number): GameState {
  if (moment === "menu") return { connection: "connected", match: null };
  const players = NAMES.map((_, index) => player(index, seconds));
  const first = players[0] as Player;
  const running = moment === "playing";
  const clock = moment === "ended" ? 0 : 204 - (running ? Math.floor(seconds) % 200 : 0);
  return {
    connection: "connected",
    match: {
      key: "example",
      guid: null,
      startedAt: 0,
      joinedInProgress: false,
      phase: PHASES[moment],
      paused: false,
      perspective: "spectator",
      localPlayer: null,
      arena: "Stadium_P",
      playlist: null,
      clock: { seconds: clock, overtime: false },
      teams: [
        { number: 0, name: "Blue", score: 2, primaryColor: "#1873FF", secondaryColor: "#E5E5E5" },
        { number: 1, name: "Orange", score: 1, primaryColor: "#C26418", secondaryColor: "#E5E5E5" },
      ],
      players,
      ball: { speed: Math.round(60 + 40 * Math.sin(seconds * 1.3)), team: 0 },
      target: ref(first),
      winner: moment === "ended" ? 0 : null,
      savedReplay: null,
      replayPosition: null,
    },
  };
}

const ref = ({ shortcut, name, team }: Player): PlayerRef => ({ shortcut, name, team });

export class ExampleGame implements Game {
  #moment: Moment = "playing";
  readonly #states = new Set<() => void>();
  readonly #events = new Set<(event: GameEvent) => void>();
  readonly #start = performance.now();

  set moment(moment: Moment) {
    this.#moment = moment;
    for (const send of this.#states) send();
  }

  get state(): GameState {
    return exampleState(this.#moment, (performance.now() - this.#start) / 1000);
  }

  onState(listener: (state: GameState) => void, maxRate: number): Stop {
    const send = () => listener(this.state);
    this.#states.add(send);
    queueMicrotask(() => this.#states.has(send) && send());
    // An example has no need for more.
    const timer = setInterval(send, 1000 / Math.min(maxRate, 30));
    return () => {
      this.#states.delete(send);
      clearInterval(timer);
    };
  }

  onEvent(listener: (event: GameEvent) => void): Stop {
    this.#events.add(listener);
    return () => void this.#events.delete(listener);
  }

  /** Makes a player score, for elements that only appear at that time. */
  score(): void {
    const players = exampleState("playing", 0).match?.players ?? [];
    const scorer = players[Math.floor(Math.random() * players.length)] as Player;
    const assister = players.find((one) => one.team === scorer.team && one !== scorer);
    const common = { at: Date.now(), matchKey: "example", inReplay: false };
    const stat = (name: string, one: Player): GameEvent => ({
      ...common,
      type: "statEarned",
      data: { stat: name, label: name, player: ref(one), other: null },
    });
    const goal: GameEvent = {
      ...common,
      type: "goalScored",
      data: {
        scorer: ref(scorer),
        assister: assister ? ref(assister) : null,
        lastTouch: ref(scorer),
        speed: 112,
        roundSeconds: 38,
        location: { x: 0, y: 5120, z: 300 },
      },
    };
    // The game also announces both players on their own.
    const events = [goal, stat("Goal", scorer), ...(assister ? [stat("Assist", assister)] : [])];
    for (const listener of [...this.#events]) {
      for (const event of events) listener(event);
    }
  }
}
