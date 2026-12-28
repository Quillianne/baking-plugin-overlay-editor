/** The state of the editor, and everything the user can do to a scene. */

import type { ElementEntry, Settings } from "@bakingcore/overlay";
import type { Baking } from "@bakingcore/sdk";
import type { FromFrame, PreviewSource } from "../scene/preview.ts";
import {
  ELEMENTS,
  SCENES,
  newId,
  type Item,
  type Scene,
  type SceneSummary,
} from "../shared/scene.ts";
import { complete } from "../shared/settings.ts";
import { elementKey, type Offer, type Status } from "../stage/stage.ts";
import { boundsOf, centre, tidy, type Point, type Side } from "./geometry.ts";
import { History } from "./history.ts";
import * as items from "./items.ts";
import { inLanguage, t } from "./language.ts";

const CLIPBOARD = "baking-overlay-items";

export interface Definition {
  version: number;
  settings: Settings;
}

export interface EditorOptions {
  /** Edits this scene and never opens another one. */
  only?: string;
  /** Opens this scene at the start, rather than the last one. */
  first?: string | undefined;
  /** How long to wait for another change before saving, in milliseconds. */
  saveAfter?: number;
}

export type Saving =
  | { is: "saved" }
  | { is: "saving" }
  | { is: "failed"; reason: string }
  /** Another window saved this scene too. */
  | { is: "conflict" };

export class Editor {
  scenes = $state.raw<SceneSummary[]>([]);
  /** False until the list of scenes is known. */
  loaded = $state(false);
  /** Never modified in place: each change replaces it. */
  scene = $state.raw<Scene>();
  selection = $state.raw<ReadonlySet<string>>(new Set());
  offers = $state.raw<Offer[]>([]);
  definitions = $state.raw<Record<string, Definition>>({});
  statuses = $state.raw<Record<string, Status>>({});
  source = $state<PreviewSource>("playing");
  saving = $state.raw<Saving>({ is: "saved" });
  canUndo = $state(false);
  canRedo = $state(false);

  readonly selected = $derived(items.pick(this.scene?.items ?? [], this.selection));
  /** What moves and changes: locked items stay as they are. */
  readonly editable = $derived(
    new Set(this.selected.filter((item) => !item.locked).map(({ id }) => id)),
  );

  readonly #history = new History<Scene>();
  /** The revision that the current scene comes from. */
  #revision = 0;
  /** What is saved, to know whether something is left to save. */
  #savedScene: Scene | undefined;
  /** The scene the user last asked for. */
  #opening: string | undefined;
  #timer: ReturnType<typeof setTimeout> | undefined;
  #work: Promise<void> | undefined;
  /** The scene as it was when the user started to drag something. */
  #before: Scene | undefined;

  constructor(
    readonly baking: Baking,
    private readonly options: EditorOptions = {},
  ) {
    baking.extensions<ElementEntry>(ELEMENTS, (offers) => (this.offers = offers));
    baking.watch<SceneSummary[]>(`${SCENES}/list`, (list) => void this.#listed(list));
  }

  // Scenes

  async #listed(list: SceneSummary[]): Promise<void> {
    this.scenes = list;
    const { only } = this.options;
    const first = !this.loaded;
    this.loaded = true;
    const current = this.scene && list.find(({ id }) => id === this.scene?.id);
    if (this.scene && !current) {
      // Deleted, here or in another window.
      clearTimeout(this.#timer);
      this.#take(undefined, 0);
      this.#opening = undefined;
    }
    if (only) {
      if (!this.scene && list.some(({ id }) => id === only)) await this.open(only);
    } else if (!this.scene && !this.#opening && list[0]) {
      const last = first
        ? (this.options.first ?? (await this.baking.storage.get<string>("editor/scene")))
        : undefined;
      await this.open(list.some(({ id }) => id === last) ? (last as string) : list[0].id);
    }
    if (current && current.revision > this.#revision && !this.#work && !this.#dirty) {
      await this.reload();
    }
  }

  async open(id: string): Promise<void> {
    this.#opening = id;
    if (id === this.scene?.id) return;
    await this.flush();
    const { scene, revision } = await this.#read(id);
    // The user chose another one in the meantime.
    if (this.#opening !== id) return;
    this.#take(scene, revision);
    if (!this.options.only) void this.baking.storage.set("editor/scene", id);
  }

  /** Forgets what was done here since another window saved the scene. */
  async reload(): Promise<void> {
    if (!this.scene) return;
    const { scene, revision } = await this.#read(this.scene.id);
    this.#take(scene, revision);
  }

  async create(scene?: Scene): Promise<void> {
    await this.flush();
    const names = new Set(this.scenes.map(({ name }) => name));
    let n = this.scenes.length + 1;
    while (names.has(t("sceneName", { n }))) n++;
    const next: Scene = scene ?? {
      id: newId(),
      name: t("sceneName", { n }),
      width: 1920,
      height: 1080,
      items: [],
    };
    // The list changes before the answer comes, and must not open another scene.
    this.#opening = next.id;
    await this.baking.call(`${SCENES}/save`, { scene: next });
    await this.open(next.id);
  }

  async duplicateScene(): Promise<void> {
    if (!this.scene) return;
    const name = t("copyOf", { name: this.scene.name }).slice(0, 100);
    await this.create({ ...this.scene, id: newId(), name });
  }

  async removeScene(): Promise<void> {
    if (!this.scene) return;
    clearTimeout(this.#timer);
    await this.#work;
    await this.baking.call(`${SCENES}/remove`, { id: this.scene.id });
  }

  #read(id: string): Promise<{ scene: Scene; revision: number }> {
    return this.baking.call(`${SCENES}/read`, { id });
  }

  #take(scene: Scene | undefined, revision: number): void {
    const same = scene?.id === this.scene?.id;
    this.scene = scene;
    this.#savedScene = scene;
    this.#revision = revision;
    this.#before = undefined;
    this.#history.clear();
    this.#historyChanged();
    if (!same) this.statuses = {};
    this.select(same ? this.selection : []);
    this.saving = { is: "saved" };
  }

  // Changes

  /**
   * Replaces the scene. Changes with the same `kind`, one right after the
   * other, are undone together.
   */
  change(change: Partial<Scene>, kind?: string): void {
    if (!this.scene) return;
    this.#history.add(this.scene, kind);
    this.#historyChanged();
    this.scene = { ...this.scene, ...change };
    this.#saveSoon();
  }

  changeItems(change: (items: Item[]) => Item[], kind?: string): void {
    if (!this.scene) return;
    const next = change(this.scene.items);
    if (next !== this.scene.items) this.change({ items: next }, kind);
  }

  /** Changes the selected items that are not locked. */
  edit(change: (item: Item) => Item, kind?: string): void {
    this.changeItems((all) => items.edit(all, this.editable, change), kind);
  }

  setProp(name: string, value: unknown): void {
    this.edit((item) => ({ ...item, props: { ...item.props, [name]: value } }), `prop ${name}`);
  }

  /** While dragging, the scene changes at each move but counts as one change. */
  drag(next: Item[]): void {
    if (!this.scene) return;
    this.#before ??= this.scene;
    this.scene = { ...this.scene, items: next };
  }

  drop(): void {
    const before = this.#before;
    this.#before = undefined;
    if (!before || !this.scene) return;
    this.#history.add(before);
    this.#historyChanged();
    this.#saveSoon();
  }

  /** Puts everything back where it was. */
  cancelDrag(): void {
    if (this.#before) this.scene = this.#before;
    this.#before = undefined;
  }

  undo(): void {
    this.#travel((scene) => this.#history.undo(scene));
  }

  redo(): void {
    this.#travel((scene) => this.#history.redo(scene));
  }

  #travel(go: (scene: Scene) => Scene | undefined): void {
    if (!this.scene || this.#before) return;
    const next = go(this.scene);
    if (!next) return;
    this.scene = next;
    this.#historyChanged();
    this.select(this.selection);
    this.#saveSoon();
  }

  #historyChanged(): void {
    this.canUndo = this.#history.canUndo;
    this.canRedo = this.#history.canRedo;
  }

  // Saving

  get #dirty(): boolean {
    return this.scene !== this.#savedScene;
  }

  #saveSoon(): void {
    // The user must first say which version to keep.
    if (this.saving.is === "conflict") return;
    this.saving = { is: "saving" };
    clearTimeout(this.#timer);
    this.#timer = setTimeout(() => void this.flush(), this.options.saveAfter ?? 250);
  }

  /** Saves right now what is left to save. */
  async flush(): Promise<void> {
    clearTimeout(this.#timer);
    await this.#work;
    if (this.#dirty && this.saving.is !== "conflict") {
      this.#work = this.#save(this.#revision);
      await this.#work;
    }
  }

  /** Replaces what the other window saved. */
  async keepMine(): Promise<void> {
    this.saving = { is: "saving" };
    this.#work = this.#save(undefined);
    await this.#work;
  }

  async #save(base: number | undefined): Promise<void> {
    const { scene } = this;
    if (!scene) return;
    try {
      const { revision } = await this.baking.call<{ revision: number }>(`${SCENES}/save`, {
        scene,
        ...(base !== undefined && { base }),
      });
      this.#revision = revision;
      this.#savedScene = scene;
      this.saving = this.#dirty ? { is: "saving" } : { is: "saved" };
    } catch (error) {
      const reason = error instanceof Error ? error.message : String(error);
      const latest = this.scenes.find(({ id }) => id === scene.id);
      const conflict = latest && latest.revision > this.#revision;
      this.saving = conflict ? { is: "conflict" } : { is: "failed", reason };
    } finally {
      this.#work = undefined;
    }
  }

  // Selection

  select(ids: Iterable<string>, { alone = false } = {}): void {
    const all = this.scene?.items ?? [];
    const known = new Set(items.pick(all, new Set(ids)).map(({ id }) => id));
    this.selection = alone ? known : items.withGroups(all, known);
  }

  toggle(id: string): void {
    const unit = items.withGroups(this.scene?.items ?? [], new Set([id]));
    this.select(
      this.selection.has(id) ? this.selection.difference(unit) : this.selection.union(unit),
    );
  }

  selectAll(): void {
    this.select((this.scene?.items ?? []).filter((i) => !i.locked && !i.hidden).map((i) => i.id));
  }

  // Items

  offerOf(item: Item): Offer | undefined {
    return this.offers.find(
      ({ plugin, entry }) => plugin === item.plugin && entry.id === item.element,
    );
  }

  definitionOf(item: Item): Definition | undefined {
    return this.definitions[elementKey(item.plugin, item.element)];
  }

  titleOf(item: Item): string {
    if (item.name) return item.name;
    const offer = this.offerOf(item);
    return offer ? inLanguage(offer.entry.title) : item.element;
  }

  /** Every setting of an item, including those never changed. */
  valuesOf(item: Item): Record<string, unknown> {
    return complete(this.definitionOf(item)?.settings ?? {}, item.props);
  }

  /** Adds an element around a point, or in the middle of the scene. */
  add({ plugin, entry }: Offer, at?: Point): void {
    if (!this.scene) return;
    const { width, height } = entry.size;
    const middle = at ?? centre({ x: 0, y: 0, width: this.scene.width, height: this.scene.height });
    const item: Item = {
      id: newId(),
      plugin,
      element: entry.id,
      // Corrected once the module is loaded, if it is the first of its kind.
      version: this.definitions[elementKey(plugin, entry.id)]?.version ?? 1,
      x: tidy(middle.x - width / 2),
      y: tidy(middle.y - height / 2),
      width,
      height,
      props: {},
    };
    // Several in a row must not hide each other.
    if (!at) {
      while (this.scene.items.some((other) => other.x === item.x && other.y === item.y)) {
        item.x += 20;
        item.y += 20;
      }
    }
    this.changeItems((all) => [...all, item]);
    this.select([item.id]);
  }

  remove(): void {
    const { editable } = this;
    if (editable.size > 0) this.changeItems((all) => items.remove(all, editable));
    this.select(this.selection.difference(editable));
  }

  duplicate(): void {
    this.#addCopies(this.selected, 20);
  }

  /** As text, so that items can go from one scene or window to another. */
  copied(): string | undefined {
    if (this.selected.length === 0) return undefined;
    return JSON.stringify({ [CLIPBOARD]: this.selected });
  }

  /** Says whether the text held items. */
  paste(text: string): boolean {
    let found: unknown;
    try {
      found = (JSON.parse(text) as Record<string, unknown> | null)?.[CLIPBOARD];
    } catch {
      return false;
    }
    if (!Array.isArray(found) || !this.scene) return false;
    const originals = found as Item[];
    const taken = originals.some(({ x, y }) =>
      this.scene?.items.some((other) => other.x === x && other.y === y),
    );
    this.#addCopies(originals, taken ? 20 : 0);
    return true;
  }

  #addCopies(originals: Item[], shift: number): void {
    if (originals.length === 0) return;
    const added = items.copies(originals, shift);
    this.changeItems((all) => [...all, ...added]);
    this.select(added.map(({ id }) => id));
  }

  nudge(x: number, y: number): void {
    const { editable } = this;
    if (editable.size > 0) this.changeItems((all) => items.moveBy(all, editable, x, y), "nudge");
  }

  reorder(direction: items.Direction): void {
    this.changeItems((all) => items.reorder(all, this.selection, direction));
  }

  align(side: Side): void {
    const { width, height } = this.scene ?? { width: 0, height: 0 };
    const scene = { x: 0, y: 0, width, height };
    this.changeItems((all) => items.align(all, this.editable, side, scene));
  }

  distribute(axis: "x" | "y"): void {
    this.changeItems((all) => items.distribute(all, this.editable, axis));
  }

  group(): void {
    if (this.selection.size > 1) this.changeItems((all) => items.group(all, this.selection));
  }

  ungroup(): void {
    this.changeItems((all) => items.ungroup(all, this.selection));
  }

  /** The box around the selection, or nothing. */
  get bounds() {
    return boundsOf(this.selected);
  }

  // What the frame that draws the scene says

  heard(message: FromFrame): void {
    switch (message.type) {
      case "status":
        this.statuses = { ...this.statuses, [message.item]: message.status };
        break;
      case "definition": {
        const { element, version, settings } = message;
        this.definitions = { ...this.definitions, [element]: { version, settings } };
        this.#adopt(element, version);
        break;
      }
      case "migrated": {
        const { item, version, props } = message;
        this.#correct((one) => (one.id === item ? { ...one, version, props } : one));
        break;
      }
    }
  }

  /** New items have no settings yet, so any version suits them. */
  #adopt(element: string, version: number): void {
    this.#correct((one) =>
      elementKey(one.plugin, one.element) === element &&
      one.version !== version &&
      Object.keys(one.props).length === 0
        ? { ...one, version }
        : one,
    );
  }

  /** Changes that the user did not make, and so cannot undo. */
  #correct(change: (item: Item) => Item): void {
    if (!this.scene) return;
    const next = this.scene.items.map(change);
    if (next.every((item, index) => item === this.scene?.items[index])) return;
    this.scene = { ...this.scene, items: next };
    this.#saveSoon();
  }
}
