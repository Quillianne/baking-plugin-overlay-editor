/** Draws a scene. The page seen in OBS and the editor both use it. */

import type {
  ElementContext,
  ElementDefinition,
  ElementEntry,
  ElementHandle,
  Settings,
  Size,
  Values,
} from "@bakingcore/overlay-elements";
import type { ExtensionEntry, Stop } from "@bakingcore/sdk";
import {
  elementKey,
  isNow,
  pictureId,
  shownItems,
  type Item,
  type Moment,
  type Motion,
  type Move,
  type Now,
  type Scene,
  type Viewer,
} from "../shared/scene.ts";
import { momentWith, NO_SCREEN, type Screen } from "../shared/screen.ts";
import { complete, migrate } from "../shared/settings.ts";
import { savedBy, shownBy } from "../shared/variants.ts";
import { momentOf, rateOf, viewerOf, type Game } from "./game.ts";

export type Offer = ExtensionEntry<ElementEntry>;

export interface StageOptions {
  root: HTMLElement;
  game: Game;
  language: string;
  /** In the editor. */
  preview: boolean;
  watch(plugin: string, item: string, listener: (value: unknown) => void): Stop;
  call(plugin: string, item: string, input: unknown): Promise<unknown>;
  /** Address of a picture kept with the scenes. */
  picture(id: string): Promise<string>;
  /** Loads the module of an element. */
  load?(url: string): Promise<unknown>;
  onNow?(now: Now): void;
  onStatus?(item: string, status: Status): void;
  /** The settings of an element are known once its module is loaded. */
  onDefinition?(element: string, definition: ElementDefinition): void;
  /** Settings saved with an older version of an element were converted. */
  onMigrated?(item: string, element: string, version: number, props: Record<string, unknown>): void;
}

/**
 * What the editor shows. Only a match that is held at one moment has examples of
 * what could happen: with the others, elements show what really does.
 */
export type Mode = "held" | "running" | "real";

export type Status =
  | { is: "loading" }
  | { is: "ready" }
  /** No active plugin offers this element. */
  | { is: "missing" }
  | { is: "failed"; message: string };

export class Stage {
  readonly #views = new Map<string, View>();
  #offers = new Map<string, Offer>();
  #scene: Scene | undefined;
  /** In the menus, nothing tells who is there: the last one, or a player. */
  #now: Now = { moment: "menu", viewer: "player" };
  /** The moment of the match, which a screen may replace. */
  #match: Moment | undefined;
  #screen = NO_SCREEN;
  #told: Now | undefined;
  #selected: ReadonlySet<string> = new Set();
  #mode: Mode = "real";
  /** What was last checked for each element that an item keeps without showing it. */
  readonly #checked = new Map<string, string>();
  readonly #stop: Stop;

  constructor(private readonly options: StageOptions) {
    this.#stop = options.game.onState((state) => {
      this.#match = momentOf(state);
      this.#goTo(viewerOf(state) ?? this.#now.viewer);
    }, 10);
  }

  /** What is shown around the matches. */
  set screen(screen: Screen) {
    this.#screen = screen;
    if (this.#match) this.#goTo(this.#now.viewer);
  }

  #goTo(viewer: Viewer): void {
    const moment = momentWith(this.#screen, this.#match ?? "menu");
    if (moment !== this.#now.moment || viewer !== this.#now.viewer) {
      this.#now = { moment, viewer };
      for (const view of this.#views.values()) view.place(this.#now);
    }
    if (this.#told === this.#now) return;
    this.#told = this.#now;
    this.options.onNow?.(this.#now);
  }

  set mode(mode: Mode) {
    if (mode === this.#mode) return;
    const examples = (one: Mode) => one === "held";
    const again = examples(mode) !== examples(this.#mode);
    this.#mode = mode;
    for (const view of this.#views.values()) {
      view.mode = mode;
      view.place(this.#now);
      if (again) view.restart();
    }
  }

  /** In the editor, what is selected can be seen even when it is not its moment. */
  select(ids: Iterable<string>): void {
    this.#selected = new Set(ids);
    for (const [id, view] of this.#views) {
      view.selected = this.#selected.has(id);
      view.place(this.#now);
    }
  }

  /** What plugins offer at the moment. */
  offer(entries: Offer[]): void {
    this.#offers = new Map(
      entries.map((offer) => [elementKey(offer.plugin, offer.entry.id), offer]),
    );
    this.#draw();
  }

  show(scene: Scene | undefined): void {
    this.#scene = scene;
    this.#draw();
  }

  destroy(): void {
    this.#stop();
    for (const view of this.#views.values()) view.destroy();
    this.#views.clear();
  }

  #draw(): void {
    const items = this.#scene ? shownItems(this.#scene) : [];
    const { root } = this.options;
    root.style.width = `${this.#scene?.width ?? 0}px`;
    root.style.height = `${this.#scene?.height ?? 0}px`;

    const kept = new Set(items.map((item) => item.id));
    for (const [id, view] of this.#views) {
      if (!kept.has(id)) {
        view.destroy();
        this.#views.delete(id);
      }
    }
    for (const [depth, item] of items.entries()) {
      let view = this.#views.get(item.id);
      if (!view) {
        view = new View(this.options, item, this.#mode);
        view.selected = this.#selected.has(item.id);
        this.#views.set(item.id, view);
        root.append(view.box);
      }
      // Moving the box in the page instead would restart videos and animations.
      view.box.style.zIndex = String(depth);
      const { key, version, props } = shownBy(item, this.#offers);
      view.update({ ...item, version, props }, this.#offers.get(key), this.#now);
      if (this.options.preview && item.variants) this.#checkOthers(item, key);
    }
  }

  /**
   * The editor changes the settings that variants share all at once, so it needs
   * to know those that are not shown, in their latest version.
   */
  #checkOthers(item: Item, shown: string): void {
    for (const { key, version } of savedBy(item)) {
      const offer = this.#offers.get(key);
      if (key === shown || !offer) continue;
      const id = `${item.id} ${key}`;
      const check = `${version} ${offer.baseUrl}${offer.entry.module}`;
      if (this.#checked.get(id) === check) continue;
      this.#checked.set(id, check);
      loadElement(this.options, offer).then(
        (definition) => {
          if (this.#checked.get(id) !== check) return;
          this.options.onDefinition?.(key, definition);
          // It may have changed in the meantime.
          const now = this.#scene?.items.find((one) => one.id === item.id);
          const saved = now && savedBy(now).find((one) => one.key === key);
          if (!saved) return;
          const props = migrate(definition, saved.props, saved.version);
          if (props === saved.props) return;
          this.options.onMigrated?.(item.id, key, definition.version ?? 1, props);
        },
        // The user will know if it is ever shown.
        (error: unknown) => console.warn(key, error),
      );
    }
  }
}

async function loadElement({ load }: StageOptions, offer: Offer): Promise<ElementDefinition> {
  const url = offer.baseUrl + offer.entry.module;
  const module = (await (load ? load(url) : import(/* @vite-ignore */ url))) as {
    default?: ElementDefinition;
  };
  if (typeof module.default?.mount !== "function") {
    throw new Error("the module has no `mount` function in its default export");
  }
  return module.default;
}

const AWAY: Record<Exclude<Move, "none">, Keyframe> = {
  fade: { opacity: 0 },
  left: { opacity: 0, transform: "translateX(-60%)" },
  right: { opacity: 0, transform: "translateX(60%)" },
  top: { opacity: 0, transform: "translateY(-100%)" },
  bottom: { opacity: 0, transform: "translateY(100%)" },
  zoom: { opacity: 0, transform: "scale(0.6)" },
  // Beyond the box, where shadows are.
  wipe: { clipPath: "inset(-20% 100% -20% -20%)" },
};
const HERE: Partial<Record<Move, Keyframe>> = { wipe: { clipPath: "inset(-20% -20% -20% -20%)" } };
/** A wipe goes on in the same direction. */
const GONE: Partial<Record<Move, Keyframe>> = { wipe: { clipPath: "inset(-20% -20% -20% 100%)" } };

/** An element while it is mounted. */
interface Mounted {
  handle: ElementHandle | undefined;
  stop: AbortController;
  props: Values<Settings>;
  size: Size;
}

class View {
  readonly box = document.createElement("div");
  #item: Item;
  #offer: Offer | undefined;
  #definition: ElementDefinition | undefined;
  #mounted: Mounted | undefined;
  /** Raised at each change that makes work in progress useless. */
  #turn = 0;
  #applied: { props: string; size: string } | undefined;
  #gone = false;
  selected = false;
  #now: Now | undefined;
  #shown: boolean | undefined;
  #motion: Animation | undefined;
  /** Until it has finished to leave. */
  #leaving: ReturnType<typeof setTimeout> | undefined;

  constructor(
    private readonly options: StageOptions,
    item: Item,
    public mode: Mode,
  ) {
    this.#item = item;
    this.box.className = "item";
    this.box.dataset.id = item.id;
  }

  update(item: Item, offer: Offer | undefined, now: Now): void {
    this.#item = item;
    this.place(now);
    const source = (one: Offer | undefined) => one && one.baseUrl + one.entry.module;
    if (source(offer) !== source(this.#offer) || (!offer && !this.#offer && this.#turn === 0)) {
      this.#offer = offer;
      void this.#load();
    } else if (this.#definition) {
      void this.#apply();
    }
  }

  /** Starts the element again, for what it was only told at the start. */
  restart(): void {
    this.#turn++;
    this.#unmount();
    if (this.#definition) void this.#apply();
    // Its module is still coming.
    else if (this.#offer) void this.#load();
  }

  place(now: Now): void {
    this.#now = now;
    const { style } = this.box;
    const { x, y, width, height, rotation = 0, opacity = 1, hidden, motion } = this.#item;
    style.width = `${width}px`;
    style.height = `${height}px`;
    style.transform = `translate(${x}px, ${y}px) rotate(${rotation}deg)`;
    const shown = isNow(this.#item, now);
    const live = !this.options.preview || this.mode === "running";
    if (this.#shown !== shown) {
      const first = this.#shown === undefined;
      this.#shown = shown;
      this.#stopMotion();
      if (motion && live && !first && !hidden) this.#move(shown, motion);
    }
    // Otherwise the box fades by itself, through its style.
    style.transition = motion ? "none" : "";
    // Dimmed rather than hidden, so that it can still be changed.
    const dimmed = !shown && !live && this.selected;
    const seen = shown || this.#leaving !== undefined;
    style.opacity = String(seen ? opacity : dimmed ? opacity * 0.25 : 0);
    style.visibility = hidden || !(seen || dimmed) ? "hidden" : "visible";
  }

  #move(comes: boolean, motion: Motion): void {
    const { duration, delay = 0 } = motion;
    const move = comes ? motion.in : motion.out;
    const host = this.box.firstElementChild;
    if (move === "none" || !host) return;
    const here = HERE[move] ?? {};
    const away = AWAY[move];
    this.#motion = comes
      ? host.animate([away, here], { duration, delay, easing: "cubic-bezier(0.2, 0.8, 0.2, 1)", fill: "backwards" })
      : host.animate([here, GONE[move] ?? away], { duration, easing: "ease-in", fill: "forwards" });
    // Cancelling it is not an error.
    this.#motion.finished.catch(() => {});
    if (comes) return;
    // OBS may pause animations of a source that is not shown, but not timers.
    this.#leaving = setTimeout(() => {
      this.#stopMotion();
      if (this.#now) this.place(this.#now);
    }, duration);
  }

  #stopMotion(): void {
    clearTimeout(this.#leaving);
    this.#leaving = undefined;
    this.#motion?.cancel();
    this.#motion = undefined;
  }

  destroy(): void {
    this.#gone = true;
    clearTimeout(this.#leaving);
    this.#turn++;
    this.#unmount();
    this.box.remove();
  }

  async #load(): Promise<void> {
    const turn = ++this.#turn;
    this.#unmount();
    this.#definition = undefined;
    const offer = this.#offer;
    if (!offer) {
      this.#report({ is: "missing" });
      return;
    }
    this.#report({ is: "loading" });
    try {
      const definition = await loadElement(this.options, offer);
      if (turn !== this.#turn) return;
      this.#definition = definition;
      this.options.onDefinition?.(elementKey(offer.plugin, offer.entry.id), definition);
      await this.#apply();
    } catch (error) {
      if (turn === this.#turn) this.#fail(error);
    }
  }

  /** Brings the element to what the item says, with as little work as possible. */
  async #apply(): Promise<void> {
    const definition = this.#definition;
    const offer = this.#offer;
    if (!definition || !offer) return;
    const { width, height, version } = this.#item;
    const props = JSON.stringify([this.#item.props, version]);
    const size = JSON.stringify([width, height]);
    const { props: oldProps, size: oldSize } = this.#applied ?? {};
    if (props === oldProps && size === oldSize) return;
    this.#applied = { props, size };

    try {
      if (props !== oldProps) {
        const turn = ++this.#turn;
        const values = await this.#values(definition, offer);
        if (turn !== this.#turn) return;
        if (this.#mounted?.handle?.update) {
          this.#mounted.props = values;
          this.#mounted.handle.update(values);
        } else {
          await this.#mount(definition, offer, values);
          return;
        }
      }
      if (this.#mounted && size !== oldSize) {
        this.#mounted.size = { width, height };
        this.#mounted.handle?.resize?.({ width, height });
      }
    } catch (error) {
      this.#fail(error);
    }
  }

  async #values(definition: ElementDefinition, offer: Offer): Promise<Values<Settings>> {
    const settings: Settings = definition.props ?? {};
    const { id: item, version } = this.#item;
    const saved = migrate(definition, this.#item.props, version);
    if (saved !== this.#item.props) {
      const element = elementKey(offer.plugin, offer.entry.id);
      this.options.onMigrated?.(item, element, definition.version ?? 1, saved);
    }
    const values = complete(settings, saved);
    for (const [name, setting] of Object.entries(settings)) {
      if (setting.type !== "image") continue;
      const id = pictureId(values[name]);
      if (id) {
        // A lost picture must not take the element with it.
        values[name] = await this.options.picture(id).catch(() => "");
      } else if (values[name] === setting.default && setting.default !== "") {
        values[name] = new URL(offer.baseUrl + setting.default, document.baseURI).href;
      }
    }
    return Object.freeze(values) as Values<Settings>;
  }

  async #mount(
    definition: ElementDefinition,
    offer: Offer,
    props: Values<Settings>,
  ): Promise<void> {
    this.#unmount();
    const { width, height } = this.#item;
    const stop = new AbortController();
    const mounted: Mounted = { handle: undefined, stop, props, size: { width, height } };
    this.#mounted = mounted;

    // A shadow root cannot be removed, so each mount gets a new host.
    const host = document.createElement("div");
    host.className = "host";
    this.box.replaceChildren(host);
    const root = host.attachShadow({ mode: "open" });
    let handle: ElementHandle | void;
    try {
      handle = await definition.mount(root, this.#context(definition, offer, mounted));
    } catch (error) {
      stop.abort();
      if (this.#mounted === mounted) throw error;
      return;
    }
    if (this.#mounted !== mounted) {
      // The element took time to start and is no longer wanted.
      handle?.destroy?.();
      return;
    }
    mounted.handle = handle ?? undefined;
    this.#report({ is: "ready" });
    if (mounted.size.width !== width || mounted.size.height !== height) {
      mounted.handle?.resize?.(mounted.size);
    }
  }

  #context(definition: ElementDefinition, offer: Offer, mounted: Mounted): ElementContext {
    const { options } = this;
    const { signal } = mounted.stop;
    // An error in one element must not stop the others, nor go unnoticed.
    const guarded =
      <T>(listener: (value: T) => void) =>
      (value: T) => {
        if (signal.aborted) return;
        try {
          listener(value);
        } catch (error) {
          this.#fail(error);
        }
      };
    const until = (stop: Stop): Stop => {
      if (signal.aborted) stop();
      else signal.addEventListener("abort", stop, { once: true });
      return () => {
        signal.removeEventListener("abort", stop);
        stop();
      };
    };
    return {
      get props() {
        return mounted.props as never;
      },
      get size() {
        return mounted.size;
      },
      language: options.language,
      preview: options.preview && this.mode === "held",
      baseUrl: offer.baseUrl,
      signal,
      game: {
        onState: (listener, rate) =>
          until(options.game.onState(guarded(listener), rateOf(rate))),
        onEvent: (listener) => until(options.game.onEvent(guarded(listener))),
      },
      watch: <T>(item: string, listener: (value: T) => void) => {
        const receive = guarded(listener);
        let real = false;
        const example = definition.examples?.[item];
        if (options.preview && example !== undefined) {
          queueMicrotask(() => !real && receive(structuredClone(example) as T));
        }
        return until(
          options.watch(offer.plugin, item, (value) => {
            real = true;
            receive(value as T);
          }),
        );
      },
      call: <T>(item: string, input?: unknown) =>
        options.call(offer.plugin, item, input) as Promise<T>,
    };
  }

  #unmount(): void {
    const mounted = this.#mounted;
    this.#mounted = undefined;
    this.#applied = undefined;
    if (!mounted) return;
    mounted.stop.abort();
    try {
      mounted.handle?.destroy?.();
    } catch (error) {
      console.error(error);
    }
    this.box.replaceChildren();
  }

  #fail(error: unknown): void {
    if (this.#gone) return;
    const { plugin, entry } = this.#offer ?? { plugin: "", entry: { id: "" } };
    console.error(elementKey(plugin, entry.id), error);
    this.#report({ is: "failed", message: error instanceof Error ? error.message : String(error) });
  }

  #report(status: Status): void {
    this.options.onStatus?.(this.#item.id, status);
  }
}
