import type { GameEvent, GameState } from "@bakingcore/sdk";

/** A text, or one per language with at least English. */
export type Text = string | ({ en: string } & Record<string, string>);

/** An entry of `baking.overlay-editor@1/elements`, written in `baking.json`. */
export interface ElementEntry {
  /** Unique within the plugin. Saved scenes refer to it: never change it. */
  id: string;
  title: Text;
  description?: Text;
  /** The module, relative to the `web` folder of the plugin. */
  module: string;
  /**
   * Another version of an element, as `plugin/element`: `baking.elements/clock`.
   * Users then choose between them on what they placed. That plugin is not
   * needed: without it, this is an element like any other.
   */
  variantOf?: string;
  /** A picture for the list of elements, relative to the `web` folder. */
  icon?: string;
  /** The size of a new element, in pixels of the scene. */
  size: Size;
  /** Resizing keeps the proportions. */
  keepRatio?: boolean;
}

/** An entry of `baking.overlay-editor@1/templates`, written in `baking.json`. */
export interface TemplateEntry {
  /** Unique within the plugin. */
  id: string;
  title: Text;
  description?: Text;
  /** A scene exported by the editor, relative to the `web` folder of the plugin. */
  scene: string;
  /** What it looks like, relative to the `web` folder. */
  picture?: string;
  /** The same overlay with other settings, such as each theme. Users choose one. */
  looks?: TemplateLook[];
}

export interface TemplateLook {
  title: Text;
  picture?: string;
  /** Values for the settings that the items of the file already have. */
  props: Record<string, unknown>;
}

export interface Size {
  width: number;
  height: number;
}

// Settings

/** What every setting accepts. */
export interface SettingOptions {
  /** The name of the setting if absent. */
  label?: Text;
  help?: Text;
  /** Settings with the same group are shown together, under this title. */
  group?: Text;
  /**
   * Only shown when other settings have these values:
   * `{ showLogo: true, unit: ["kmh", "mph"] }`. The value is kept when hidden.
   */
  when?: Record<string, string | number | boolean | (string | number | boolean)[]>;
}

export interface Option<V extends string = string> {
  value: V;
  label: Text;
}

/** A CSS colour, `#rrggbb` or `#rrggbbaa`. */
export interface ColorSetting extends SettingOptions {
  type: "color";
  default: string;
}
export interface TextSetting extends SettingOptions {
  type: "text";
  default: string;
  multiline?: boolean;
  placeholder?: Text;
}
export interface NumberSetting extends SettingOptions {
  type: "number";
  default: number;
  min?: number;
  max?: number;
  step?: number;
  /** Shown after the number, such as `px`. */
  unit?: string;
}
export interface ToggleSetting extends SettingOptions {
  type: "toggle";
  default: boolean;
}
/** One value from a list. */
export interface ChoiceSetting<V extends string = string> extends SettingOptions {
  type: "choice";
  default: V;
  options: Option<V>[];
}
/** Several values from a list, in the order chosen by the user. */
export interface ChoicesSetting<V extends string = string> extends SettingOptions {
  type: "choices";
  default: V[];
  options: Option<V>[];
}
/**
 * A picture given by the user. The element receives an address it can load, or
 * an empty text when there is none. The default is an address too, relative to
 * the `web` folder of the plugin.
 */
export interface ImageSetting extends SettingOptions {
  type: "image";
  default: string;
}
/** A value for the CSS property `font-family`. */
export interface FontSetting extends SettingOptions {
  type: "font";
  default: string;
}

export type Setting =
  | ColorSetting
  | TextSetting
  | NumberSetting
  | ToggleSetting
  | ChoiceSetting
  | ChoicesSetting
  | ImageSetting
  | FontSetting;

export type Settings = Record<string, Setting>;

/** The values an element receives for the settings it declares. */
export type Values<S extends Settings> = {
  readonly [K in keyof S]: S[K] extends ChoicesSetting<infer V>
    ? readonly V[]
    : S[K] extends ChoiceSetting<infer V>
      ? V
      : S[K] extends ToggleSetting
        ? boolean
        : S[K] extends NumberSetting
          ? number
          : string;
};

// Elements

/** What the module of an element exports by default. */
export interface ElementDefinition<S extends Settings = Settings> {
  /**
   * Version of the settings, 1 if absent. Raise it when a setting changes
   * meaning, and give `migrate`. Adding one needs neither.
   */
  version?: number;
  props?: S;
  /** Turns values saved with an older version into those of this version. */
  migrate?(values: Record<string, unknown>, from: number): Record<string, unknown>;
  /**
   * Values shown in the editor for the data of other plugins, as long as there
   * are no real ones: `{ "example.goals@1/count": { blue: 2, orange: 1 } }`.
   */
  examples?: Record<string, unknown>;
  /**
   * Draws the element in `root`, which has the size chosen by the user and
   * whose styles are isolated. Called once per element placed in a scene.
   */
  mount(
    root: ShadowRoot,
    context: ElementContext<S>,
  ): ElementHandle<S> | void | Promise<ElementHandle<S> | void>;
}

export interface ElementHandle<S extends Settings = Settings> {
  /** The user changed settings. Without it, the element is mounted again. */
  update?(props: Values<S>): void;
  /** The size changed. Not needed when the CSS adapts by itself. */
  resize?(size: Size): void;
  /** The element goes away. What came from the context stops by itself. */
  destroy?(): void;
}

export interface ElementContext<S extends Settings = Settings> {
  /** Current values, complete and valid. */
  readonly props: Values<S>;
  /** Current size, in pixels of the scene. */
  readonly size: Size;
  /** Language of the app, such as `fr`. */
  readonly language: string;
  /**
   * Shown in the editor, with an invented match held at one moment: the element
   * can show examples of what only happens at times, such as a goal. It is
   * mounted again when this changes.
   */
  readonly preview: boolean;
  /** Address of the `web` folder of the plugin, ending with `/`. */
  readonly baseUrl: string;
  /** Aborted when the element goes away. */
  readonly signal: AbortSignal;

  readonly game: {
    /** The state, starting with the current one. At most 30 per second by default. */
    onState(listener: (state: GameState) => void, options?: { maxRate?: number }): Stop;
    /** What happens: goals, saves, the end of the match... */
    onEvent(listener: (event: GameEvent) => void): Stop;
  };

  /**
   * Receives a value published by a plugin, such as `example.goals@1/count`.
   * The `uses` field of `baking.json` must mention the contract.
   */
  watch<T = unknown>(item: string, listener: (value: T) => void): Stop;
  /** Calls a function of a plugin, among those open to scenes. */
  call<T = unknown>(item: string, input?: unknown): Promise<T>;
}

/** Stops what the call that returned it had started. */
export type Stop = () => void;

// Shorthands

/** Returns its argument. It lets TypeScript find the type of the settings. */
export function defineElement<const S extends Settings = {}>(
  definition: ElementDefinition<S>,
): ElementDefinition<S>;

type More<T extends Setting> = Omit<T, "type" | "default" | "options">;

export function color(value: string, options?: More<ColorSetting>): ColorSetting;
export function text(value: string, options?: More<TextSetting>): TextSetting;
export function number(value: number, options?: More<NumberSetting>): NumberSetting;
export function toggle(value: boolean, options?: More<ToggleSetting>): ToggleSetting;
export function image(value: string, options?: More<ImageSetting>): ImageSetting;
export function font(value: string, options?: More<FontSetting>): FontSetting;
/** `choice("kmh", { kmh: "km/h", mph: "mph" }, { label: "Unit" })` */
export function choice<const V extends string>(
  value: NoInfer<V>,
  options: Record<V, Text>,
  more?: More<ChoiceSetting>,
): ChoiceSetting<V>;
export function choices<const V extends string>(
  values: NoInfer<V>[],
  options: Record<V, Text>,
  more?: More<ChoicesSetting>,
): ChoicesSetting<V>;
