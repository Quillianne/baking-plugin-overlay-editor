import { expect, test } from "vitest";
import { momentWith, NO_SCREEN } from "../src/shared/screen.ts";

test("without anything asked, scenes follow the match", () => {
  expect(momentWith(NO_SCREEN, "menu")).toBe("menu");
  expect(momentWith(NO_SCREEN, "goal")).toBe("goal");
});

test("a plugin only covers what is between the matches", () => {
  const asked = { ...NO_SCREEN, asked: "waiting" } as const;
  expect(momentWith(asked, "menu")).toBe("waiting");
  expect(momentWith(asked, "playing")).toBe("playing");
  expect(momentWith(asked, "ended")).toBe("ended");
});

test("what the user chose wins", () => {
  expect(momentWith({ ...NO_SCREEN, mode: "paused", asked: "waiting" }, "playing")).toBe("paused");
  expect(momentWith({ ...NO_SCREEN, mode: "match", asked: "waiting" }, "menu")).toBe("menu");
});
