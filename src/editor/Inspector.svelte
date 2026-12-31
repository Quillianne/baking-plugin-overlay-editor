<script lang="ts">
  /** What can be changed: the selected items or, without any, the scene. */
  import type { Setting } from "@bakingcore/overlay-elements";
  import {
    freeplays,
    moments,
    moves,
    pictureId,
    viewers,
    type Freeplay,
    type Item,
    type Moment,
    type Motion,
    type Move,
    type Viewer,
  } from "../shared/scene.ts";
  import { isShown, shared } from "../shared/settings.ts";
  import { offerKey } from "../shared/variants.ts";
  import type { Editor } from "./editor.svelte.ts";
  import Field from "./Field.svelte";
  import { tidyAngle, type Side } from "./geometry.ts";
  import Icon, { type IconName } from "./Icon.svelte";
  import type { Direction } from "./items.ts";
  import { inLanguage, t } from "./language.ts";
  import Looks, { type Look } from "./Looks.svelte";
  import NumberField from "./NumberField.svelte";
  import PictureField from "./PictureField.svelte";

  const {
    editor,
    onadd,
  }: {
    editor: Editor;
    /** The user is about to choose an element. */
    onadd: () => void;
  } = $props();

  const selected = $derived(editor.selected);
  /** Its values are the ones shown when several items are selected. */
  const first = $derived(selected[0]);
  const alone = $derived(selected.length === 1);
  const frozen = $derived(editor.editable.size === 0);
  /** What can show the selected items, when they are all versions of one element. */
  const family = $derived(
    first && selected.every((i) => editor.originalOf(i) === editor.originalOf(first))
      ? editor.familyOf(first)
      : [],
  );
  const looks = $derived(
    family.map((offer): Look => {
      const { plugin, entry } = offer;
      const key = offerKey(offer);
      const { version, props } = (first && editor.savedAs(first, key)) ?? { version: 1, props: {} };
      return {
        title: inLanguage(entry.title),
        note: offer.pluginName,
        description: entry.description && inLanguage(entry.description),
        plugin,
        element: entry.id,
        version,
        props,
        pressed: first !== undefined && key === editor.shownBy(first),
        // Its settings are needed to choose it.
        choose: editor.definitions[key] && (() => editor.wear(key)),
      };
    }),
  );
  const pluginOf = (key: string) => key.slice(0, key.indexOf("/"));
  /** The plugin of the chosen variant, when something else has to replace it. */
  const absent = $derived(
    first?.variant && editor.shownBy(first) !== first.variant ? pluginOf(first.variant) : undefined,
  );
  const status = $derived(first && editor.statuses[first.id]);
  /** Those of different elements too, such as the same theme for all of them. */
  const settings = $derived(shared(selected.map((i) => editor.definitionOf(i)?.settings ?? {})));
  const values = $derived(first ? editor.valuesOf(first) : {});

  /** Whatever the element, the setting of this name is chosen with pictures. */
  const theme = $derived(settings.theme?.type === "choice" && isShown(settings.theme, values) ? settings.theme : undefined);
  const themes = $derived.by((): Look[] => {
    const offer = first && editor.offerOf(first);
    const saved = first && editor.savedAs(first, editor.shownBy(first));
    if (!theme || !offer || !saved) return [];
    return theme.options.map(({ value, label }) => ({
      title: inLanguage(label),
      plugin: offer.plugin,
      element: offer.entry.id,
      version: saved.version,
      props: { ...saved.props, theme: value },
      pressed: values.theme === value,
      choose: () => editor.setProp("theme", value),
    }));
  });

  /** Settings under their titles, in the order of their first appearance. */
  const groups = $derived.by(() => {
    const found = new Map<string, [string, Setting][]>();
    for (const [name, setting] of Object.entries(settings)) {
      if (!isShown(setting, values) || (name === "theme" && themes.length > 1)) continue;
      const title = setting.group ? inLanguage(setting.group) : "";
      found.set(title, [...(found.get(title) ?? []), [name, setting]]);
    }
    return [...found];
  });

  const sides: Side[] = ["left", "centre", "right", "top", "middle", "bottom"];
  const directions: Direction[] = ["front", "forward", "backward", "back"];

  const place = (change: Partial<Item>) =>
    editor.edit((item) => ({ ...item, ...change }), Object.keys(change).join());

  const layer = $derived(editor.layer);
  const layers = $derived(editor.scene?.layers ?? []);
  /** The layer that holds everything selected, "" for none. */
  const holder = $derived.by(() => {
    const ids = new Set(selected.map((i) => layers.find(({ id }) => id === i.layer)?.id ?? ""));
    return ids.size === 1 ? [...ids][0] : undefined;
  });

  const limiting = $derived(layers.find(({ id, during }) => id === holder && during));

  function toggled(during: Moment[], moment: Moment, on: boolean): Moment[] {
    return moments.filter((one) => (one === moment ? on : during.includes(one)));
  }

  let sceneName = $state<HTMLInputElement>();

  /** Selects the name of the scene, which is only here when nothing is selected. */
  export function editName() {
    sceneName?.focus();
    sceneName?.select();
  }

  const USUAL: Motion = { in: "fade", out: "fade", duration: 400 };
  const BACKDROPS = ["dark", "light", "grid"] as const;
</script>

{#snippet tool(icon: IconName, label: string, action: () => void, disabled = false)}
  <button class="quiet" title={label} aria-label={label} {disabled} onclick={action}>
    <Icon name={icon} />
  </button>
{/snippet}

{#snippet visibility(
  { during, viewer, motion }: Pick<Item, "during" | "viewer" | "motion">,
  disabled: boolean,
  change: (next: Pick<Item, "during" | "viewer" | "motion">) => void,
)}
  {const onchange = (next: Moment[] | undefined) => change({ during: next })}
  {const set = (next: Partial<Motion>) => change({ motion: { ...(motion ?? USUAL), ...next } })}
  <h3>{t("visible")}</h3>
  <select
    aria-label={t("visible")}
    {disabled}
    value={during ? "sometimes" : "always"}
    onchange={(event) =>
      onchange(event.currentTarget.value === "always" ? undefined : ["countdown", "playing", "goal"])}
  >
    <option value="always">{t("always")}</option>
    <option value="sometimes">{t("sometimes")}</option>
  </select>
  {#if during}
    <div class="switches">
      {#each moments as moment (moment)}
        <label>
          {t(moment)}
          <input
            type="checkbox"
            {disabled}
            checked={during.includes(moment)}
            onchange={(event) => onchange(toggled(during, moment, event.currentTarget.checked))}
          />
        </label>
      {/each}
    </div>
  {/if}
  <label class="field">
    {t("seenAs")}
    <select
      aria-label={t("seenAs")}
      {disabled}
      value={viewer ?? "all"}
      onchange={({ currentTarget: { value } }) =>
        change({ viewer: value === "all" ? undefined : (value as Viewer) })}
    >
      <option value="all">{t("everyone")}</option>
      {#each viewers as one (one)}<option value={one}>{t(one)}</option>{/each}
    </select>
  </label>
  <h3>{t("motion")}</h3>
  <p class="soft">{t("motionHelp")}</p>
  <div class="pair">
    {#each [["in", "motionIn"], ["out", "motionOut"]] as const as [way, label] (way)}
      <label class="field">
        {t(label)}
        <select aria-label={t(label)} {disabled} value={motion?.[way] ?? "usual"} onchange={({ currentTarget: { value } }) =>
          value === "usual" ? change({ motion: undefined }) : set({ [way]: value as Move })}
        >
          <option value="usual">{t("usual")}</option>
          {#each moves as move (move)}<option value={move}>{t(`move_${move}`)}</option>{/each}
        </select>
      </label>
    {/each}
    {#if motion}
      <div class="field">
        <span>{t("duration")}</span>
        <NumberField label={t("duration")} unit="ms" min={0} max={10000} value={motion.duration} {disabled} onchange={(duration) => set({ duration })} />
      </div>
      <div class="field">
        <span>{t("delay")}</span>
        <NumberField label={t("delay")} unit="ms" min={0} max={10000} value={motion.delay ?? 0} {disabled} onchange={(delay) => set({ delay })} />
      </div>
    {/if}
  </div>
{/snippet}

{#if layer}
  <section>
    <h2>{layer.name}</h2>
    <div class="tools" role="toolbar" aria-label={t("order")}>
      {#each directions as direction (direction)}
        {@render tool(direction, t(direction), () => editor.reorder(direction), selected.length === 0)}
      {/each}
      {@render tool("copy", t("duplicate"), () => editor.duplicate())}
      {@render tool("ungroup", t("dissolve"), () => editor.dissolveLayer(layer.id))}
      {@render tool("trash", t("delete"), () => editor.remove(), layer.locked)}
    </div>
    <label class="field">
      {t("name")}
      <input
        type="text"
        maxlength="100"
        value={layer.name}
        oninput={(event) => {
          const name = event.currentTarget.value.trim();
          if (name) editor.editLayer(layer.id, { name }, `layer ${layer.id}`);
        }}
        onblur={(event) => (event.currentTarget.value = layer.name)}
      />
    </label>
  </section>
  <section>
    {@render visibility(layer, false, (change) => editor.editLayer(layer.id, change))}
  </section>
{:else if first}
  <section>
    <h2>{alone ? editor.titleOf(first) : t("selected", { n: selected.length })}</h2>
    {#if alone && status?.is === "missing"}
      <p class="notice">{t("missingHelp", { plugin: pluginOf(editor.shownBy(first)) })}</p>
    {:else if alone && status?.is === "failed"}
      <p class="notice">{t("failed", { message: status.message })}</p>
    {/if}
    <div class="tools" role="toolbar" aria-label={t("align")}>
      {#each sides as side (side)}
        {@render tool(side, `${t("align")}: ${t(side)}`, () => editor.align(side), frozen)}
      {/each}
      {#if selected.length > 2}
        {@render tool("spreadX", t("spreadX"), () => editor.distribute("x"), frozen)}
        {@render tool("spreadY", t("spreadY"), () => editor.distribute("y"), frozen)}
      {/if}
    </div>
    <div class="tools" role="toolbar" aria-label={t("order")}>
      {#each directions as direction (direction)}
        {@render tool(direction, t(direction), () => editor.reorder(direction))}
      {/each}
      {@render tool("copy", t("duplicate"), () => editor.duplicate())}
      {#if first.group && selected.every(({ group }) => group === first.group)}
        {@render tool("ungroup", t("ungroup"), () => editor.ungroup())}
      {:else if !alone}
        {@render tool("group", t("group"), () => editor.group())}
      {/if}
      {@render tool("trash", t("delete"), () => editor.remove(), frozen)}
    </div>
  </section>

  {#if looks.length > 1 || absent}
    <section>
      <h3>{t("appearance")}</h3>
      {#if absent}<p class="soft">{t("appearanceGone", { plugin: absent })}</p>{/if}
      {#if looks.length > 1}
        <p class="soft">{t("appearanceHelp")}</p>
        <Looks {editor} item={first} {looks} label={t("appearance")} disabled={frozen} />
      {/if}
    </section>
  {/if}

  {#if theme && themes.length > 1}
    {const title = $derived(theme.label ? inLanguage(theme.label) : "theme")}
    <section>
      <h3>{title}</h3>
      {#if theme.help}<p class="soft">{inLanguage(theme.help)}</p>{/if}
      <Looks {editor} item={first} looks={themes} label={title} disabled={frozen} small />
    </section>
  {/if}

  <section>
    <h3>{t("position")}</h3>
    <div class="pair">
      {#if alone}
        <NumberField label="X" prefix="X" value={first.x} disabled={frozen} onchange={(x) => place({ x })} />
        <NumberField label="Y" prefix="Y" value={first.y} disabled={frozen} onchange={(y) => place({ y })} />
      {/if}
      <NumberField label={t("width")} prefix={t("width").slice(0, 1)} min={1} max={16384} value={first.width} disabled={frozen} onchange={(width) => place({ width })} />
      <NumberField label={t("height")} prefix={t("height").slice(0, 1)} min={1} max={16384} value={first.height} disabled={frozen} onchange={(height) => place({ height })} />
      <div class="field">
        <span class="soft">{t("rotation")}</span>
        <NumberField label={t("rotation")} unit="°" value={first.rotation ?? 0} disabled={frozen} onchange={(angle) => place({ rotation: tidyAngle(angle) })} />
      </div>
      <div class="field">
        <span class="soft">{t("opacity")}</span>
        <NumberField label={t("opacity")} unit="%" min={0} max={100} value={(first.opacity ?? 1) * 100} disabled={frozen} onchange={(percent) => place({ opacity: percent / 100 })} />
      </div>
    </div>
  </section>

  <section>
    <h3>{t("layer")}</h3>
    <select
      aria-label={t("layer")}
      value={holder}
      onchange={(event) => editor.moveToLayer(event.currentTarget.value || undefined)}
    >
      {#if holder === undefined}<option value={undefined} hidden></option>{/if}
      <option value="">{t("noLayerChosen")}</option>
      {#each layers.toReversed() as { id, name } (id)}
        <option value={id}>{name}</option>
      {/each}
      <option value="new">{t("newLayer")}</option>
    </select>
  </section>

  {#each groups as [title, members] (title)}
    <section>
      {#if title}<h3>{title}</h3>{/if}
      {#each members as [name, setting] (name)}
        <Field
          {editor}
          {name}
          {setting}
          value={values[name]}
          disabled={frozen}
          onchange={(value) => editor.setProp(name, value)}
        />
      {/each}
    </section>
  {/each}

  <section>
    {@render visibility(first, frozen, place)}
    {#if limiting}<p class="soft">{t("layerMoments", { name: limiting.name })}</p>{/if}
  </section>
{:else if editor.scene}
  {const scene = $derived(editor.scene)}
  <section>
    <h2>{t("scene")}</h2>
    <label class="field">
      {t("name")}
      <input
        bind:this={sceneName}
        type="text"
        maxlength="100"
        value={scene.name}
        oninput={(event) => {
          const name = event.currentTarget.value.trim();
          if (name) editor.change({ name }, "name");
        }}
        onblur={(event) => (event.currentTarget.value = editor.scene?.name ?? "")}
      />
    </label>
    <div class="field">
      {t("size")}
      <div class="pair">
        <NumberField label={t("width")} prefix={t("width").slice(0, 1)} unit="px" min={16} max={16384} value={scene.width} onchange={(width) => editor.change({ width: Math.round(width) }, "width")} />
        <NumberField label={t("height")} prefix={t("height").slice(0, 1)} unit="px" min={16} max={16384} value={scene.height} onchange={(height) => editor.change({ height: Math.round(height) }, "height")} />
      </div>
    </div>
  </section>
  <section>
    <h3>{t("inFreeplay")}</h3>
    <p class="soft">{t("inFreeplayHelp")}</p>
    <select
      aria-label={t("inFreeplay")}
      value={scene.freeplay ?? "own"}
      onchange={(event) => editor.setFreeplay(event.currentTarget.value as Freeplay)}
    >
      {#each freeplays as one (one)}<option value={one}>{t(`freeplay_${one}`)}</option>{/each}
    </select>
    {#if (scene.freeplay ?? "own") === "own" && !editor.covers("freeplay")}
      <p class="soft">{t("freeplayEmpty")}</p>
      <button
        onclick={() => {
          editor.addCover("freeplay");
          onadd();
        }}>{t("makeOne")}</button
      >
    {/if}
  </section>
  <section>
    <h3>{t("backdrop")}</h3>
    <p class="soft">{t("backdropHelp")}</p>
    <select
      aria-label={t("backdrop")}
      value={pictureId(scene.backdrop) ? "picture" : (scene.backdrop ?? "dark")}
      onchange={(event) => editor.change({ backdrop: event.currentTarget.value })}
    >
      {#each BACKDROPS as backdrop (backdrop)}
        <option value={backdrop}>{t(backdrop)}</option>
      {/each}
      {#if pictureId(scene.backdrop)}<option value="picture">{t("picture")}</option>{/if}
    </select>
    <PictureField
      {editor}
      label={t("backdrop")}
      value={scene.backdrop ?? ""}
      onchange={(value) => editor.change({ backdrop: value || undefined })}
    />
  </section>
{/if}

<style>
  section {
    display: grid;
    gap: 10px;
    padding: 14px 16px;
    border-bottom: 1px solid var(--line);
  }
  section:last-child {
    border-bottom: 0;
  }
  h2 {
    overflow-wrap: anywhere;
  }
  .tools {
    display: flex;
    flex-wrap: wrap;
    margin: 0 -7px;
  }
  .tools button {
    min-width: 31px;
  }
  .pair {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 8px;
  }
  .switches {
    display: grid;
    gap: 6px;
  }
  .switches label {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
  }
  .field {
    display: grid;
    gap: 4px;
  }
  .notice {
    padding: 8px 10px;
    background: var(--bad-ground);
    overflow-wrap: anywhere;
  }
</style>
