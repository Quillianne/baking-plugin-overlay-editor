/** Keeps the scenes and their pictures. */

import { createHash } from "node:crypto";
import { picturesOf, type Picture, type Scene, type SceneSummary } from "../shared/scene.ts";

export interface Storage {
  get<T>(key: string): Promise<T | null>;
  set(key: string, value: unknown): Promise<void>;
  delete(key: string): Promise<boolean>;
  keys(prefix?: string): Promise<string[]>;
}

interface Saved {
  scene: Scene;
  revision: number;
}

export class Library {
  /** In the order they were created. */
  readonly #scenes = new Map<string, Saved>();
  /** Each change waits for the one before, so that none is lost. */
  #last: Promise<unknown> = Promise.resolve();

  private constructor(
    private readonly storage: Storage,
    private readonly changed: (list: SceneSummary[]) => Promise<void>,
  ) {}

  static async open(
    storage: Storage,
    changed: (list: SceneSummary[]) => Promise<void>,
  ): Promise<Library> {
    const library = new Library(storage, changed);
    const order = (await storage.get<string[]>("order")) ?? [];
    for (const id of order) {
      const saved = await storage.get<Saved>(`scene/${id}`);
      if (saved) library.#scenes.set(id, saved);
    }
    await library.#forgetPictures();
    await changed(library.list());
    return library;
  }

  list(): SceneSummary[] {
    return [...this.#scenes.values()].map(({ scene, revision }) => ({
      id: scene.id,
      name: scene.name,
      width: scene.width,
      height: scene.height,
      revision,
    }));
  }

  read(id: string): Saved {
    const saved = this.#scenes.get(id);
    if (!saved) throw new Error("this scene does not exist");
    return saved;
  }

  save(scene: Scene, base?: number): Promise<{ revision: number }> {
    return this.#inTurn(async () => {
      const current = this.#scenes.get(scene.id);
      if (base !== undefined && current?.revision !== base) {
        throw new Error("this scene was changed elsewhere");
      }
      const saved = { scene, revision: (current?.revision ?? 0) + 1 };
      await this.storage.set(`scene/${scene.id}`, saved);
      this.#scenes.set(scene.id, saved);
      if (!current) await this.#saveOrder();
      await this.changed(this.list());
      return { revision: saved.revision };
    });
  }

  remove(id: string): Promise<void> {
    return this.#inTurn(async () => {
      if (!this.#scenes.delete(id)) return;
      await this.#saveOrder();
      await this.storage.delete(`scene/${id}`);
      await this.changed(this.list());
    });
  }

  async picture(id: string): Promise<Picture> {
    const picture = await this.storage.get<Picture>(`picture/${id}`);
    if (!picture) throw new Error("this picture does not exist");
    return picture;
  }

  /** The same picture added twice is kept once. */
  async addPicture(picture: Picture): Promise<{ id: string }> {
    const hash = createHash("sha256").update(picture.type).update("\0").update(picture.data);
    const id = hash.digest("hex");
    await this.storage.set(`picture/${id}`, { type: picture.type, data: picture.data });
    return { id };
  }

  #saveOrder(): Promise<void> {
    return this.storage.set("order", [...this.#scenes.keys()]);
  }

  /**
   * Only at the start: until then, undoing in the editor can bring back a
   * picture that no scene uses any more.
   */
  async #forgetPictures(): Promise<void> {
    const used = new Set([...this.#scenes.values()].flatMap(({ scene }) => [...picturesOf(scene)]));
    for (const key of await this.storage.keys("picture/")) {
      if (!used.has(key.slice("picture/".length))) await this.storage.delete(key);
    }
  }

  #inTurn<T>(action: () => Promise<T>): Promise<T> {
    const result = this.#last.then(action);
    this.#last = result.catch(() => {});
    return result;
  }
}
