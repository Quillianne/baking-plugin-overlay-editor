import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { Screens } from "../src/logic/screens.ts";

beforeEach(() => vi.useFakeTimers({ now: 1_000_000 }));
afterEach(() => vi.useRealTimers());

function open() {
  const screen = vi.fn(async () => {});
  const keys = vi.fn(async () => {});
  return { screens: new Screens({ screen, keys }), screen, keys };
}

test("keys choose the screen and tell which one it is", async () => {
  const { screens, screen, keys } = open();
  await screens.start();
  expect(keys).toHaveBeenLastCalledWith(expect.objectContaining({ auto: expect.objectContaining({ lit: true }) }));
  await screens.press("waiting");
  expect(screen).toHaveBeenLastCalledWith({ mode: "waiting", asked: null, until: null });
  expect(keys).toHaveBeenLastCalledWith(
    expect.objectContaining({
      auto: expect.objectContaining({ lit: false }),
      waiting: expect.objectContaining({ lit: true }),
    }),
  );
});

test("the countdown key starts, shows the time left, and stops", async () => {
  const { screens, screen, keys } = open();
  await screens.count(Date.now() + 90_000);
  const shown = (title: unknown) =>
    expect(keys).toHaveBeenLastCalledWith(
      expect.objectContaining({ countdown: expect.objectContaining({ title }) }),
    );
  shown("1:30");
  await vi.advanceTimersByTimeAsync(2010);
  shown("1:28");
  await screens.press("countdown");
  expect(screen).toHaveBeenLastCalledWith({ mode: "auto", asked: null, until: null });
  // The same duration again.
  await screens.press("countdown");
  shown("1:30");
  await vi.advanceTimersByTimeAsync(91_000);
  shown({ en: "Countdown", fr: "Compte à rebours" });
  expect(vi.getTimerCount()).toBe(0);
});
