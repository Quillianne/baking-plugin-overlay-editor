/** The state of the editor, and everything the user can do to a scene. */

import type { ElementEntry, Settings, TemplateEntry } from "@bakingcore/overlay-elements";
import type { Baking } from "@bakingcore/sdk";
import type { FromFrame, PreviewSource } from "../scene/preview.ts";
import {
  ELEMENTS,
  SCENES,
  TEMPLATES,
  elementKey,
  newId,
  shownItems,
  type Freeplay,
  type Item,
  type Layer,
  type Now,
  type Scene,
  type SceneSummary,
  type Viewer,
} from "../shared/scene.ts";
import { NO_SCREEN, type Cover, type Mode, type Screen } from "../shared/screen.ts";
import { complete } from "../shared/settings.ts";
import {
  UNKNOWN,
  asVariant,
  familyOf,
  keyOf,
  offerKey,
  savedBy,
  shownBy,
  variantsAmong,
  wear,
  withProp,
  withSaved,
  type DefinitionOf,
} from "../shared/variants.ts";
import type { Offer, Status } from "../stage/stage.ts";
import { boundsOf, centre, tidy, type Point, type Side } from "./geometry.ts";
import { History } from "./history.ts";
import * as items from "./items.ts";
import * as layers from "./layers.ts";
import { inLanguage, t } from "./language.ts";
import type { TemplateOffer } from "./templates.ts";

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
  templates = $state.raw<TemplateOffer[]>([]);
  definitions = $state.raw<Record<string, Definition>>({});
  statuses = $state.raw<Record<string, Status>>({});
  /** A new object at each choice: the same moment again ends a goal being played. */
  chosen = $state.raw<{ source: PreviewSource; viewer: Viewer }>({
    source: "playing",
    viewer: "spectator",
  });
  /** What the preview shows now, whatever was chosen. */
  now = $state.raw<Now>({ moment: "playing", viewer: "spectator" });
  /** The preview goes through a goal. */
  playing = $state(false);
  /** What the scenes on stream show around the matches. */
  screen = $state.raw<Screen>(NO_SCREEN);
  saving = $state.raw<Saving>({ is: "saved" });
  canUndo = $state(false);
  canRedo = $state(false);

  readonly selected = $derived(items.pick(this.scene?.items ?? [], this.selection));
  /** The items as they are shown: a layer can hide and lock what it holds. */
  readonly shown = $derived(this.scene ? shownItems(this.scene) : []);
  /** What moves and changes: locked items stay as they are. */
  readonly editable = $derived(
    new Set(items.pick(this.shown, this.selection).filter((i) => !i.locked).map(({ id }) => id)),
  );
  #layer = $state<string>();
  /** The layer that the user chose in the list. What it holds is selected too. */
  readonly layer = $derived(this.scene && layers.layerOf(this.scene, this.#layer));

  readonly #offerByKey = $derived(new Map(this.offers.map((offer) => [offerKey(offer), offer])));
  /** The offers that are a choice on another element, with that element. */
  readonly variants = $derived(variantsAmong(this.offers));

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
    baking.extensions<TemplateEntry>(TEMPLATES, (offers) => (this.templates = offers));
    baking.watch<SceneSummary[]>(`${SCENES}/list`, (list) => void this.#listed(list));
    baking.watch<Screen>(`${SCENES}/screen`, (screen) => (this.screen = screen));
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
    if (current && current.revision > this.#revision && !this.#work && !this.#dirty && !this.#before) {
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

  /** So that a template used twice gives two scenes the user can tell apart. */
  freeName(name: string): string {
    const names = new Set(this.scenes.map((scene) => scene.name));
    let free = name;
    for (let n = 2; names.has(free); n++) free = `${name} ${n}`;
    return free;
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
    this.#selectAgain(same);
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
    if (next !== this.scene.items) this.change(layers.gather({ ...this.scene, items: next }), kind);
  }

  /** Changes the layers, or the order of what they hold. */
  #arrange(change: (scene: Scene) => Scene, kind?: string): void {
    const { scene } = this;
    if (!scene) return;
    const next = change(scene);
    const same =
      next.layers === scene.layers &&
      next.items.length === scene.items.length &&
      next.items.every((item, index) => item === scene.items[index]);
    if (!same) this.change(next, kind);
  }

  /** Changes the selected items that are not locked. */
  edit(change: (item: Item) => Item, kind?: string): void {
    this.changeItems((all) => items.edit(all, this.editable, change), kind);
  }

  setProp(name: string, value: unknown): void {
    this.edit(
      (item) => withProp(item, name, value, this.#offerByKey, this.#definition),
      `prop ${name}`,
    );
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
    this.#selectAgain(true);
    this.#saveSoon();
  }

  #historyChanged(): void {
    this.canUndo = this.#history.canUndo;
    this.canRedo = this.#history.canRedo;
  }

  // Saving

  /** The scene without the drag in progress, which can still be cancelled. */
  get #settled(): Scene | undefined {
    return this.#before ?? this.scene;
  }

  get #dirty(): boolean {
    return this.#settled !== this.#savedScene;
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
    const scene = this.#settled;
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
    this.#layer = undefined;
  }

  selectLayer(id: string): void {
    if (!this.scene) return;
    this.select(layers.itemsOf(this.scene, id).map((item) => item.id), { alone: true });
    this.#layer = id;
  }

  /** After the scene was replaced: what is gone is no longer selected. */
  #selectAgain(same: boolean): void {
    const layer = this.#layer;
    if (same && layer && this.scene && layers.layerOf(this.scene, layer)) this.selectLayer(layer);
    else this.select(same ? this.selection : []);
  }

  toggle(id: string): void {
    const unit = items.withGroups(this.scene?.items ?? [], new Set([id]));
    this.select(
      this.selection.has(id) ? this.selection.difference(unit) : this.selection.union(unit),
    );
  }

  selectAll(): void {
    this.select(this.shown.filter((i) => !i.locked && !i.hidden).map((i) => i.id));
  }

  // Items

  readonly #definition: DefinitionOf = (key) => this.definitions[key];

  /** The element or the variant that shows an item, as `plugin/element`. */
  shownBy(item: Item): string {
    return shownBy(item, this.#offerByKey).key;
  }

  offerOf(item: Item): Offer | undefined {
    return this.#offerByKey.get(this.shownBy(item));
  }

  definitionOf(item: Item): Definition | undefined {
    return this.definitions[this.shownBy(item)];
  }

  /** The name of the element, whichever variant shows it. */
  titleOf(item: Item): string {
    if (item.name) return item.name;
    const offer = this.#offerByKey.get(keyOf(item)) ?? this.offerOf(item);
    return offer ? inLanguage(offer.entry.title) : item.element;
  }

  /** Every setting of an item, including those never changed. */
  valuesOf(item: Item): Record<string, unknown> {
    const { key, props } = shownBy(item, this.#offerByKey);
    return complete(this.definitions[key]?.settings ?? {}, props);
  }

  /** As part of its family, if it was placed before its element was a variant. */
  #inFamily(item: Item): Item {
    return asVariant(item, this.#offerByKey.get(keyOf(item))?.entry.variantOf);
  }

  /** The element an item is a version of. */
  originalOf(item: Item): string {
    return keyOf(this.#inFamily(item));
  }

  /** Everything that can show an item, the original first. */
  familyOf(item: Item): Offer[] {
    return familyOf(this.originalOf(item), this.offers);
  }

  /** An item as another member of its family would show it. */
  worn(item: Item, key: string): Item {
    return wear(this.#inFamily(item), key, this.#offerByKey, this.#definition);
  }

  /** The settings that an item would have then. */
  savedAs(item: Item, key: string) {
    return savedBy(this.worn(item, key)).find((saved) => saved.key === key);
  }

  /** Shows the selected items with another member of their family. */
  wear(key: string): void {
    this.edit((item) => this.worn(item, key));
  }

  /** Adds an element around a point, or in the middle of the scene. */
  add({ plugin, entry }: Offer, at?: Point): void {
    if (!this.scene) return;
    const { width, height } = entry.size;
    const layer = this.#layerForNew();
    const middle = at ?? centre({ x: 0, y: 0, width: this.scene.width, height: this.scene.height });
    const added: Item = {
      id: newId(),
      plugin,
      element: entry.id,
      // Corrected once the module is loaded, if it is the first of its kind.
      version: this.definitions[elementKey(plugin, entry.id)]?.version ?? 1,
      x: tidy(middle.x - width / 2),
      y: tidy(middle.y - height / 2),
      width,
      height,
      ...(layer && { layer }),
      props: {},
    };
    const item = asVariant(added, entry.variantOf);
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

  /** The layer where the user is working, unless nothing can be done there. */
  #layerForNew(): string | undefined {
    if (!this.scene) return undefined;
    const holders = new Set(this.selected.map(({ layer }) => layer));
    const [only] = holders.size === 1 ? holders : [];
    const layer = this.layer ?? layers.layerOf(this.scene, only);
    return layer && !layer.hidden && !layer.locked ? layer.id : undefined;
  }

  /** With the layer, if the user chose one and nothing in it is locked. */
  remove(): void {
    const { editable, layer } = this;
    const kept = this.selection.difference(editable);
    this.#arrange((scene) => {
      const next =
        editable.size > 0 ? { ...scene, items: items.remove(scene.items, editable) } : scene;
      return layer && !layer.locked && kept.size === 0 ? layers.removeLayer(next, layer.id) : next;
    });
    this.select(kept);
  }

  duplicate(): void {
    const { scene, layer } = this;
    if (!scene || !layer) {
      this.#addCopies(this.selected, 20);
      return;
    }
    const name = t("copyOf", { name: layer.name }).slice(0, 100);
    const { scene: next, id } = layers.duplicateLayer(scene, layer.id, name);
    this.change(next);
    this.selectLayer(id);
  }

  // Layers

  /** With a usual name, unless one is given. */
  addLayer(change: Partial<Layer> = {}): string | undefined {
    if (!this.scene) return undefined;
    const names = new Set(this.scene.layers?.map(({ name }) => name));
    let n = names.size + 1;
    while (names.has(t("layerName", { n }))) n++;
    const { scene, id } = layers.addLayer(this.scene, t("layerName", { n }));
    this.change(layers.editLayer(scene, id, change));
    this.selectLayer(id);
    return id;
  }

  /** Puts the selected items in a layer, a new one if it is `"new"`, or in none. */
  moveToLayer(to: string | undefined): void {
    const { selection, scene } = this;
    if (!scene) return;
    if (to === "new") {
      const made = this.addLayer();
      // Undone together with the new layer.
      if (made && this.scene) this.scene = layers.setLayer(this.scene, selection, made);
    } else this.#arrange((now) => layers.setLayer(now, selection, to));
    this.select(selection, { alone: true });
  }

  editLayer(id: string, change: Partial<Layer>, kind?: string): void {
    this.#arrange((scene) => layers.editLayer(scene, id, change), kind);
  }

  /** What it holds stays in the scene. */
  dissolveLayer(id: string): void {
    this.#arrange((scene) => layers.removeLayer(scene, id));
    this.select(this.selection);
  }

  dropItems(ids: ReadonlySet<string>, target: layers.Target): void {
    this.#arrange((scene) => layers.dropItems(scene, ids, target));
  }

  dropLayer(id: string, target: layers.Target): void {
    this.#arrange((scene) => layers.dropLayer(scene, id, target));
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
    this.#arrange((scene) => layers.reorder(scene, this.selection, direction));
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

  // The preview

  get source(): PreviewSource {
    return this.chosen.source;
  }

  /** Follows the game, or stays at one moment. */
  watch(source: PreviewSource, viewer = this.chosen.viewer): void {
    this.playing = false;
    this.chosen = { source, viewer };
  }

  /** Changes the scenes on stream. The preview goes there too, to show the effect. */
  async show(mode: Mode): Promise<void> {
    await this.baking.call(`${SCENES}/chooseScreen`, { screen: mode });
    if (mode === "waiting" || mode === "paused") this.watch(mode);
    else if (this.source === "waiting" || this.source === "paused") this.watch("playing");
  }

  /** Whether the scene has something made for the waiting screen, the break or freeplay. */
  covers(cover: Cover | "freeplay"): boolean {
    return this.shown.some(({ hidden, during }) => !hidden && during?.includes(cover));
  }

  /** A layer for the elements of the waiting screen, of the break or of freeplay. */
  addCover(cover: Cover | "freeplay"): void {
    // Only one, even when nothing was put in it yet.
    const made = this.scene?.layers?.find(({ during }) => during?.length === 1 && during[0] === cover);
    if (made) this.selectLayer(made.id);
    else this.addLayer({ name: t(cover), during: [cover] });
    this.watch(cover);
  }

  /** The preview goes there too, to show the effect. */
  setFreeplay(freeplay: Freeplay): void {
    this.change({ freeplay: freeplay === "own" ? undefined : freeplay });
    this.watch("freeplay");
  }

  // What the frame that draws the scene says

  heard(message: FromFrame): void {
    switch (message.type) {
      case "now":
        this.now = message.now;
        break;
      case "played":
        if (this.playing) this.watch("playing");
        break;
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
        const { item, element, version, props } = message;
        this.#correct((one) =>
          one.id === item ? withSaved(one, element, { version, props }) : one,
        );
        break;
      }
    }
  }

  /** New items have no settings yet, so any version suits them. */
  #adopt(element: string, version: number): void {
    this.#correct((one) =>
      savedBy(one)
        .filter((saved) => saved.key === element && saved.version !== version)
        .filter(({ version, props }) => version === UNKNOWN || Object.keys(props).length === 0)
        .reduce((next, { props }) => withSaved(next, element, { version, props }), one),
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
