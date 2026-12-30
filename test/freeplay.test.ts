import type { GameState, Match } from "@bakingcore/sdk";
import { expect, test } from "vitest";
import { isNow, moments, shownItems, type Freeplay, type Item, type Moment } from "../src/shared/scene.ts";
import { exampleState } from "../src/stage/example.ts";
import { momentOf, viewerOf } from "../src/stage/game.ts";

const playing = exampleState("playing", 0).match as Match;
const state = (change: Partial<Match>): GameState => ({ connection: "connected", match: { ...playing, ...change } });
const alone = playing.players.slice(0, 1);

test.each([9, 20, 21, 73])("playlist %i is training", (playlist) => {
  expect(momentOf(state({ playlist }))).toBe("freeplay");
  expect(momentOf(state({ playlist, phase: "goal" }))).toBe("freeplay");
});

test("someone alone trains when the game does not say more", () => {
  for (const playlist of [null, 0]) {
    expect(momentOf(state({ playlist, players: alone }))).toBe("freeplay");
    expect(momentOf(state({ playlist }))).toBe("playing");
    // The others of an online match may not be there yet.
    expect(momentOf(state({ playlist, players: alone, guid: "A" }))).toBe("playing");
  }
  expect(momentOf(state({ playlist: 11, players: alone }))).toBe("playing");
});

test("a saved replay is not training", () => {
  const savedReplay = { fileName: "a" } as Match["savedReplay"];
  expect(momentOf(state({ playlist: 9, players: alone, savedReplay }))).toBe("playing");
});

test("the example is seen as the real freeplay", () => {
  const example = exampleState("freeplay", 0, undefined, "spectator");
  expect(momentOf(example)).toBe("freeplay");
  expect(viewerOf(example)).toBe("player");
});

const item = (id: string, during?: Moment[]): Item => ({
  id, plugin: "p.q", element: "e", version: 1, x: 0, y: 0, width: 10, height: 10, props: {},
  ...(during && { during }),
});

test.each<[Freeplay | undefined, string[]]>([
  [undefined, ["always", "training"]],
  ["none", []],
  ["match", ["always", "match", "layered"]],
])("with %s, freeplay shows %j", (freeplay, expected) => {
  const items = [
    item("always"),
    item("training", ["freeplay"]),
    item("match", ["countdown", "playing"]),
    item("goal", ["goal"]),
    { ...item("layered"), layer: "x" },
  ];
  const shown = shownItems({
    id: "s", name: "S", width: 100, height: 100, items,
    layers: [{ id: "x", name: "X", during: ["playing"] }],
    ...(freeplay && { freeplay }),
  });
  const at = (moment: Moment) => shown.filter((one) => isNow(one, { moment, viewer: "player" })).map(({ id }) => id);
  expect(at("freeplay")).toEqual(expected);
  // The rest does not depend on it.
  expect(at("playing")).toEqual(["always", "match", "layered"]);
  expect(at("goal")).toEqual(["always", "goal"]);
  for (const moment of moments) if (moment !== "freeplay") expect(at(moment)).toContain("always");
});
