/** An invented match, so that the editor has something to show without a game. */

import type { EventKind, GameEvent, GameState, Match, Player, PlayerRef, Stop } from "@bakingcore/sdk";
import type { Moment, Viewer } from "../shared/scene.ts";
import type { Cover } from "../shared/screen.ts";
import type { Game } from "./game.ts";

const PHASES: Record<Exclude<Moment, "menu" | Cover>, Match["phase"]> = {
  freeplay: "playing",
  countdown: "countdown",
  playing: "playing",
  goal: "goal",
  replay: "goalReplay",
  ended: "ended",
};

const GOALS = [2, 1] as const;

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

/** What a match looks like at one moment, with the goals of each team. */
export function exampleState(
  moment: Moment,
  seconds: number,
  [blue, orange]: readonly [number, number] = GOALS,
  viewer: Viewer = "spectator",
): GameState {
  if (moment === "menu" || moment === "waiting" || moment === "paused")
    return { connection: "connected", match: null };
  const all = NAMES.map((_, index) => player(index, seconds));
  const first = all[0] as Player;
  const training = moment === "freeplay";
  // While someone plays, the game may hide the cars of all the others.
  const players = training
    ? [first]
    : viewer === "spectator"
      ? all
      : all.map((one) => (one === first ? one : { ...one, car: { missing: "hidden" as const } }));
  const running = moment === "playing" || training;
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
      perspective: training ? "unknown" : viewer,
      localPlayer: viewer === "player" && !training ? first.shortcut : null,
      arena: "Stadium_P",
      playlist: training ? 9 : null,
      clock: { seconds: clock, overtime: false },
      teams: [
        { number: 0, name: "Blue", score: blue, primaryColor: "#1873FF", secondaryColor: "#E5E5E5" },
        { number: 1, name: "Orange", score: orange, primaryColor: "#C26418", secondaryColor: "#E5E5E5" },
      ],
      players,
      ball: { speed: Math.round(60 + 40 * Math.sin(seconds * 1.3)), team: 0 },
      target: ref(first),
      winner: moment !== "ended" ? null : blue >= orange ? 0 : 1,
      savedReplay: null,
      replayPosition: null,
    },
  };
}

const ref = ({ shortcut, name, team }: Player): PlayerRef => ({ shortcut, name, team });

/** How long each part of a goal lasts, in milliseconds. Shorter than in the game. */
const LASTS = { before: 1000, goal: 4000, replay: 5000, countdown: 3000 };

export class ExampleGame implements Game {
  #moment: Moment = "playing";
  #viewer: Viewer = "spectator";
  #goals: [number, number] = [...GOALS];
  #next: ReturnType<typeof setTimeout> | undefined;
  readonly #states = new Set<() => void>();
  readonly #events = new Set<(event: GameEvent) => void>();
  readonly #start = performance.now();

  /** Stays at this moment, until something else is asked. */
  hold(moment: Moment, viewer: Viewer): void {
    this.#viewer = viewer;
    clearTimeout(this.#next);
    this.#goals = [...GOALS];
    this.#enter(moment);
  }

  /** Goes through a goal as the game does, back to the match. */
  playGoal(viewer: Viewer, over: () => void): void {
    this.hold("playing", viewer);
    const then = (delay: number, step: () => void) => {
      this.#next = setTimeout(step, delay);
    };
    then(LASTS.before, () => {
      this.#score();
      then(LASTS.goal, () => {
        this.#enter("replay");
        this.#send({ type: "goalReplayStarted" });
        then(LASTS.replay, () => {
          this.#send({ type: "goalReplayEnded" });
          this.#enter("countdown");
          this.#send({ type: "countdownStarted" });
          then(LASTS.countdown, () => {
            this.#enter("playing");
            this.#send({ type: "roundStarted" });
            over();
          });
        });
      });
    });
  }

  #enter(moment: Moment): void {
    this.#moment = moment;
    for (const send of [...this.#states]) send();
  }

  #send(event: EventKind): void {
    const sent: GameEvent = { at: Date.now(), matchKey: "example", inReplay: false, ...event };
    for (const listener of [...this.#events]) listener(sent);
  }

  get state(): GameState {
    return exampleState(this.#moment, (performance.now() - this.#start) / 1000, this.#goals, this.#viewer);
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

  #score(): void {
    const { players = [] } = this.state.match ?? {};
    const scorer = players[Math.floor(Math.random() * players.length)] as Player;
    const assister = players.find((one) => one.team === scorer.team && one !== scorer);
    this.#goals[scorer.team === 0 ? 0 : 1]++;
    this.#enter("goal");
    this.#send({
      type: "goalScored",
      data: {
        scorer: ref(scorer),
        assister: assister ? ref(assister) : null,
        lastTouch: ref(scorer),
        speed: 112,
        roundSeconds: 38,
        location: { x: 0, y: 5120, z: 300 },
      },
    });
    // The game also announces both players on their own.
    const stat = (name: string, one: Player) =>
      this.#send({
        type: "statEarned",
        data: { stat: name, label: name, player: ref(one), other: null },
      });
    stat("Goal", scorer);
    if (assister) stat("Assist", assister);
  }
}
