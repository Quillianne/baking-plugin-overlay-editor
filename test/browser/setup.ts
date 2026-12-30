/** Runs the plugin in the real BakingCore, with a simulated match. */

import { spawn } from "node:child_process";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { test as base, expect, type FrameLocator, type Locator, type Page } from "@playwright/test";
import { Baking } from "@bakingcore/sdk";
import type { Item, Scene } from "../../src/shared/scene.ts";

const folder = (path: string) => fileURLToPath(new URL(path, import.meta.url));

interface App {
  /** Address of the editor. */
  editor: string;
  /** Connected with the rights of the editor. */
  baking: Baking;
}

export const test = base.extend<{ plugins: string[]; app: App; editor: EditorPage }>({
  /** Those that run with the editor, from the folder of this repository. */
  plugins: [["examples/ball-speed", "test/browser/fixtures/troubles"], { option: true }],

  app: async ({ plugins }, use) => {
    const home = await mkdtemp(join(tmpdir(), "baking-overlay-"));
    const folders = ["", ...plugins].map((path) => folder(`../../${path}`));
    const child = spawn(process.env.BAKING ?? "baking", ["dev", "--port", "0", "--speed", "4", ...folders], {
      env: { ...process.env, HOME: home, USERPROFILE: home },
    });
    let output = "";
    const address = new Promise<string>((resolve, reject) => {
      const read = (chunk: Buffer) => {
        output += String(chunk);
        const url = /Panel "Overlay editor": (\S+)/.exec(output)?.[1];
        if (url) resolve(url);
      };
      child.stdout.on("data", read);
      child.stderr.on("data", read);
      child.on("error", reject);
      child.on("exit", () => reject(new Error(`BakingCore stopped:\n${output}`)));
    });
    try {
      const editor = await address;
      const { host, hash } = new URL(editor);
      const token = new URLSearchParams(hash.slice(1)).get("token") ?? "";
      const baking = await Baking.open(`ws://${host}/api`, token);
      await use({ editor, baking });
    } finally {
      if (child.pid !== undefined && child.exitCode === null) {
        const stopped = new Promise((resolve) => child.once("exit", resolve));
        // `baking dev` misses a signal that comes while it is busy.
        const insist = setInterval(() => child.kill("SIGINT"), 500);
        child.kill("SIGINT");
        await stopped;
        clearInterval(insist);
      }
      await rm(home, { recursive: true, force: true });
    }
  },

  editor: async ({ app, page }, use) => {
    const errors: Error[] = [];
    page.on("pageerror", (error) => errors.push(error));
    await page.goto(app.editor);
    await page.getByRole("button", { name: "New overlay" }).click();
    // Only asked when a plugin offers ready-made overlays.
    const empty = page.getByRole("button", { name: "Empty overlay" });
    await empty.or(page.locator(".scene")).first().waitFor();
    if (await empty.isVisible()) await empty.click();
    const editor = new EditorPage(page, app.baking);
    await expect(editor.frame.locator("#stage")).toBeAttached();
    await use(editor);
    expect(errors).toEqual([]);
  },
});

export { expect };

export class EditorPage {
  readonly frame: FrameLocator;
  readonly items: Locator;

  constructor(
    readonly page: Page,
    readonly baking: Baking,
  ) {
    this.frame = page.frameLocator(".scene iframe");
    this.items = this.frame.locator(".item");
  }

  add(title: string): Promise<void> {
    return this.page.locator(".palette .cards").getByRole("button", { name: title }).click();
  }

  field(name: string): Locator {
    return this.page.locator("aside.right").getByLabel(name, { exact: true });
  }

  handle(name: string): Locator {
    return this.page.locator(`[data-handle="${name}"]`);
  }

  /** Where a point of the scene is on the page. */
  async at(x: number, y: number): Promise<{ x: number; y: number }> {
    const scene = this.page.locator(".scene");
    const box = await scene.boundingBox();
    if (!box) throw new Error("the scene is not shown");
    const width = await scene.evaluate((node) => (node as HTMLElement).offsetWidth);
    const zoom = box.width / width;
    return { x: box.x + x * zoom, y: box.y + y * zoom };
  }

  /** Drags from a point of the scene to another. */
  async drag(from: [number, number], to: [number, number]): Promise<void> {
    const start = await this.at(...from);
    const end = await this.at(...to);
    const { mouse } = this.page;
    await mouse.move(start.x, start.y);
    await mouse.down();
    await mouse.move((start.x + end.x) / 2, (start.y + end.y) / 2, { steps: 4 });
    await mouse.move(end.x, end.y, { steps: 4 });
    await mouse.up();
  }

  /** A scene, the first one by default, once everything is saved. */
  async saved(index = 0): Promise<Scene> {
    await expect(this.page.getByRole("status")).toHaveText("Saved");
    const list = await new Promise<{ id: string }[]>((resolve) => {
      const stop = this.baking.watch<{ id: string }[]>("baking.scenes@1/list", (value) => {
        resolve(value);
        queueMicrotask(stop);
      });
    });
    const { scene } = await this.baking.call<{ scene: Scene }>("baking.scenes@1/read", {
      id: list[index]?.id,
    });
    return scene;
  }

  async item(index = 0): Promise<Item> {
    return (await this.saved()).items[index] as Item;
  }
}
