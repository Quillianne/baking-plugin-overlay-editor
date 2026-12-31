<script lang="ts">
  import type { TemplateLook } from "@bakingcore/overlay-elements";
  import type { Baking } from "@bakingcore/sdk";
  import { tick } from "svelte";
  import Canvas from "./Canvas.svelte";
  import Dialog from "./Dialog.svelte";
  import { Editor } from "./editor.svelte.ts";
  import { exportScene, readScene } from "./exchange.ts";
  import Icon from "./Icon.svelte";
  import Inspector from "./Inspector.svelte";
  import { shortcut } from "./keys.ts";
  import type { Scene } from "../shared/scene.ts";
  import { inLanguage, t } from "./language.ts";
  import Layers from "./Layers.svelte";
  import NewScene from "./NewScene.svelte";
  import Obs from "./Obs.svelte";
  import Palette from "./Palette.svelte";
  import PanelEdge from "./PanelEdge.svelte";
  import { readTemplate, type TemplateOffer } from "./templates.ts";
  import PreviewBar from "./PreviewBar.svelte";
  import ScreenMenu from "./ScreenMenu.svelte";
  import { View } from "./view.svelte.ts";

  interface Props {
    baking: Baking;
    /** Opened at the start, rather than the last one. */
    scene?: string | undefined;
    /** Asks at the start what to make a new scene from. */
    create?: boolean;
  }
  const { baking, scene: first, create = false }: Props = $props();
  // Neither changes: when the connection is lost, the whole page loads again.
  // svelte-ignore state_referenced_locally
  const editor = new Editor(baking, { first });
  const view = new View();

  let canvas = $state<Canvas>();
  /** The one on screen: beside the scene, or in the column of a narrow page. */
  let inspector = $state<Inspector>();
  // svelte-ignore state_referenced_locally
  let dialog = $state<"new" | "obs" | "delete" | "shortcuts" | undefined>(create ? "new" : undefined);
  let menu = $state(false);
  let renewed = $state(0);
  let problem = $state("");
  let picker: HTMLInputElement;
  /** On a narrow page, one column holds everything that is around the scene. */
  let width = $state(window.innerWidth);
  const narrow = $derived(width < 900);
  let footer = $state(Infinity);
  const PANEL = { min: 200, usual: 240, max: 520 };
  let panel = $state(PANEL.usual);
  void editor.baking.storage.get<number>("editor/panel").then((saved) => {
    if (typeof saved === "number") panel = saved;
  });
  /** The scene keeps at least half of the page. */
  const panelMax = $derived(Math.max(PANEL.min, Math.min(PANEL.max, width / 2 - (narrow ? 0 : 136))));
  const panelWidth = $derived(Math.min(panel, panelMax));
  type Tab = "add" | "layers" | "settings";
  let tab = $state<Tab>("add");
  const tabs = $derived<Tab[]>(narrow ? ["add", "layers", "settings"] : ["add", "layers"]);
  const shownTab = $derived(tabs.includes(tab) ? tab : "layers");

  const saving = $derived(editor.saving);
  const mac = navigator.platform.startsWith("Mac");
  const ctrl = mac ? "⌘" : "Ctrl";

  /** Runs something that can fail, and tells the user when it does. */
  async function attempt(action: () => Promise<unknown>, message?: string) {
    problem = "";
    try {
      await action();
    } catch (error) {
      problem = message ?? (error instanceof Error ? error.message : String(error));
    }
  }

  async function importFile() {
    const file = picker.files?.[0];
    picker.value = "";
    if (!file) return;
    await attempt(
      async () => editor.create(await readScene(baking, await file.text())),
      t("importFailed"),
    );
  }

  /** Goes to the name of the scene, ready to type another one. */
  async function rename() {
    editor.select([]);
    if (narrow) tab = "settings";
    await tick();
    inspector?.editName();
  }

  /** Asks what to start from, unless there is nothing to choose. */
  function newScene() {
    if (editor.templates.length > 0) dialog = "new";
    else void attempt(() => editor.create());
  }

  async function start(template?: TemplateOffer, look?: TemplateLook) {
    dialog = undefined;
    if (!template) return attempt(() => editor.create());
    await attempt(
      async () => {
        const scene = await readTemplate(baking, template, look);
        await editor.create({ ...scene, name: editor.freeName(scene.name) });
      },
      t("templateFailed", { name: inLanguage(template.entry.title) }),
    );
  }

  const typing = (target: EventTarget | null) =>
    target instanceof HTMLElement && target.closest("input:not([type=checkbox]), textarea, select") !== null;

  function keydown(event: KeyboardEvent) {
    if (dialog || !editor.scene || event.defaultPrevented) return;
    if (event.key === "Escape") menu = false;
    if (typing(event.target)) return;
    const action = look(event) ?? shortcut(editor, event);
    if (!action) return;
    event.preventDefault();
    action();
  }

  /** The keys that change what is on screen, and not the scene. */
  function look({ key, ctrlKey, metaKey }: KeyboardEvent): (() => void) | undefined {
    if (key === "Escape") return () => editor.select([]);
    if (!ctrlKey && !metaKey) return undefined;
    switch (key) {
      case "0":
        return () => editor.scene && view.fit(editor.scene);
      case "+":
      case "=":
        return () => view.zoomBy(1.25);
      case "-":
        return () => view.zoomBy(0.8);
    }
  }

  function copy(event: ClipboardEvent) {
    if (typing(event.target) || dialog) return;
    const text = editor.copied();
    if (!text) return;
    event.preventDefault();
    event.clipboardData?.setData("text/plain", text);
    if (event.type === "cut") editor.remove();
  }

  function paste(event: ClipboardEvent) {
    if (typing(event.target) || dialog) return;
    if (editor.paste(event.clipboardData?.getData("text/plain") ?? "")) event.preventDefault();
  }
</script>

<svelte:window
  bind:innerWidth={width}
  onkeydown={keydown}
  onpagehide={() => void editor.flush()}
  onpointerdown={(event) => {
    if (!(event.target as Element).closest(".menu")) menu = false;
  }}
/>
<svelte:document oncopy={copy} oncut={copy} onpaste={paste} />

{#snippet button(icon: "undo" | "redo" | "plus" | "minus" | "fit" | "keyboard", label: string, action: () => void, disabled = false)}
  <button class="quiet" title={label} aria-label={label} {disabled} onclick={action}><Icon name={icon} /></button>
{/snippet}

{#snippet zooms(scene: Scene)}
  <div class="zooms">
    {@render button("minus", t("zoomOut"), () => view.zoomBy(0.8))}
    <span class="zoom">{Math.round(view.zoom * 100)} %</span>
    {@render button("plus", t("zoomIn"), () => view.zoomBy(1.25))}
    {@render button("fit", `${t("fit")} (${ctrl}+0)`, () => view.fit(scene))}
  </div>
{/snippet}

<input bind:this={picker} type="file" accept=".json,application/json" hidden onchange={importFile} />

{#if editor.loaded && !editor.scene && editor.scenes.length === 0}
  <div class="welcome">
    <h2 class="tall">{t("noScene")}</h2>
    <p class="soft">{t("noSceneHelp")}</p>
    <div class="row">
      <button class="main" onclick={newScene}>{t("newScene")}</button>
      <button onclick={() => picker.click()}>{t("import")}</button>
    </div>
    {#if problem}<p class="problem" role="alert">{problem}</p>{/if}
  </div>
{:else if editor.scene}
  {const scene = $derived(editor.scene)}
  <div class={["layout", narrow && "narrow"]} style:--panel="{panelWidth}px">
    <header>
      <select
        class="scenes"
        aria-label={t("scenes")}
        value={scene.id}
        onchange={(event) => attempt(() => editor.open(event.currentTarget.value))}
      >
        {#each editor.scenes as { id, name } (id)}
          <option value={id}>{id === scene.id ? scene.name : name}</option>
        {/each}
      </select>
      {@render button("plus", t("newScene"), newScene)}
      <div class="menu">
        <button class="quiet" title={t("scene")} aria-label={t("scene")} aria-expanded={menu} onclick={() => (menu = !menu)}>
          <Icon name="more" />
        </button>
        {#if menu}
          <div class="list" role="presentation" onclick={() => (menu = false)}>
            <button class="quiet" onclick={rename}>{t("rename")}</button>
            <button class="quiet" onclick={() => attempt(() => editor.duplicateScene())}>{t("duplicate")}</button>
            <button class="quiet" onclick={() => attempt(() => exportScene(baking, scene))}>{t("export")}</button>
            <button class="quiet" onclick={() => picker.click()}>{t("import")}</button>
            <button class="quiet danger" onclick={() => (dialog = "delete")}>{t("delete")}</button>
          </div>
        {/if}
      </div>
      <span class="line"></span>
      {@render button("undo", `${t("undo")} (${ctrl}+Z)`, () => editor.undo(), !editor.canUndo)}
      {@render button("redo", `${t("redo")} (${ctrl}+${t("shift")}+Z)`, () => editor.redo(), !editor.canRedo)}
      {#if !narrow}
        <span class="line"></span>
        {@render zooms(scene)}
        {@render button("keyboard", t("shortcuts"), () => (dialog = "shortcuts"))}
      {/if}
      <span class="state soft" role="status">
        {saving.is === "saving" ? t("saving") : saving.is === "saved" ? t("saved") : ""}
      </span>
      <ScreenMenu {editor} {attempt} onadd={() => (tab = "add")} />
      <button class="main" onclick={() => (dialog = "obs")}>{t("addToObs")}</button>
    </header>

    <aside class="left">
      <div class="tabs" role="tablist">
        {#each tabs as one (one)}
          <button class="quiet" role="tab" aria-selected={shownTab === one} onclick={() => (tab = one)}>{t(one)}</button>
        {/each}
      </div>
      {#if shownTab === "settings"}
        <div class="scroll"><Inspector bind:this={inspector} {editor} onadd={() => (tab = "add")} /></div>
      {:else}
        <div class="scroll padded">
          {#if shownTab === "add"}
            <Palette {editor} zoom={view.zoom} pointAt={(event) => canvas?.pointAt(event)} />
          {:else}
            <Layers {editor} />
          {/if}
        </div>
      {/if}
      <PanelEdge
        width={panelWidth}
        min={PANEL.min}
        max={panelMax}
        onresize={(to) => (panel = to ?? PANEL.usual)}
        onend={() => void baking.storage.set("editor/panel", panel)}
      />
    </aside>

    <main>
      {#if saving.is === "conflict"}
        <div class="bar" role="alert">
          {t("changedElsewhere")}
          <button onclick={() => editor.keepMine()}>{t("keepMine")}</button>
          <button onclick={() => attempt(() => editor.reload())}>{t("takeOther")}</button>
        </div>
      {:else if saving.is === "failed"}
        <div class="bar" role="alert">
          {t("notSaved", { reason: saving.reason })}
          <button onclick={() => editor.flush()}>{t("retry")}</button>
        </div>
      {:else if problem}
        <div class="bar" role="alert">
          {problem}
          <button onclick={() => (problem = "")}>{t("close")}</button>
        </div>
      {/if}
      <Canvas bind:this={canvas} {editor} {view} {renewed} />
      <footer bind:clientWidth={footer}>
        <PreviewBar {editor} short={footer < 700} ongoal={() => canvas?.tell({ type: "goal", viewer: editor.chosen.viewer })} />
        {#if narrow}{@render zooms(scene)}{/if}
      </footer>
    </main>

    {#if !narrow}
      <aside class="right"><div class="scroll"><Inspector bind:this={inspector} {editor} onadd={() => (tab = "add")} /></div></aside>
    {/if}
  </div>

  {#if dialog === "obs"}
    <Obs {editor} {scene} onclose={() => (dialog = undefined)} onrenew={() => renewed++} />
  {:else if dialog === "delete"}
    <Dialog title={t("deleteScene", { name: scene.name })} onclose={() => (dialog = undefined)}>
      <p>{t("deleteSceneHelp")}</p>
      <div class="row end">
        <button onclick={() => (dialog = undefined)}>{t("cancel")}</button>
        <button
          class="danger"
          onclick={() => {
            dialog = undefined;
            void attempt(() => editor.removeScene());
          }}>{t("delete")}</button
        >
      </div>
    </Dialog>
  {:else if dialog === "shortcuts"}
    <Dialog title={t("shortcuts")} onclose={() => (dialog = undefined)}>
      <dl>
        <dt>{t("arrows")}, {t("shift")} + {t("arrows").toLowerCase()}</dt>
        <dd>{t("shortcutMove")}</dd>
        <dt>{t("shift")} + {t("drag")}</dt>
        <dd>{t("shortcutStraight")}</dd>
        <dt>Alt + {t("drag")}</dt>
        <dd>{t("shortcutFree")}</dd>
        <dt>{t("space")} + {t("drag")}, {t("wheel")}</dt>
        <dd>{t("shortcutPan")}</dd>
        <dt>{ctrl} + {t("wheel")}</dt>
        <dd>{t("shortcutZoom")}</dd>
        <dt>{ctrl} + C, X, V, D</dt>
        <dd>{t("shortcutCopy")}</dd>
        <dt>{ctrl} + A</dt>
        <dd>{t("shortcutAll")}</dd>
        <dt>{ctrl} + G, {ctrl} + {t("shift")} + G</dt>
        <dd>{t("group")}, {t("ungroup").toLowerCase()}</dd>
        <dt>Page ↓, Page ↑</dt>
        <dd>{t("shortcutOrder")}</dd>
      </dl>
    </Dialog>
  {/if}
{/if}

{#if editor.loaded && dialog === "new"}
  <NewScene {editor} onclose={() => (dialog = undefined)} onchoose={start} />
{/if}

<style>
  .welcome {
    display: grid;
    place-content: center;
    justify-items: center;
    gap: 14px;
    height: 100%;
    padding: 24px;
    text-align: center;
  }
  .welcome p {
    max-width: 440px;
  }
  .problem {
    color: var(--bad);
  }
  .layout {
    display: grid;
    grid: "header header header" 44px "left main right" minmax(0, 1fr) / var(--panel) minmax(0, 1fr) 272px;
    height: 100%;
  }
  .narrow {
    grid: "header header" 44px "left main" minmax(0, 1fr) / var(--panel) minmax(0, 1fr);
  }
  header {
    grid-area: header;
    display: flex;
    align-items: center;
    gap: 4px;
    padding: 0 12px;
    background: var(--side);
  }
  header select.scenes {
    width: auto;
    min-width: 0;
    max-width: 220px;
    border: 0;
    background-color: var(--surface);
    font-weight: 600;
  }
  .line {
    width: 1px;
    height: 20px;
    margin: 0 6px;
    background: var(--line);
  }
  .state {
    flex: 1;
    min-width: 0;
    padding: 0 10px;
    overflow: hidden;
    text-align: right;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .menu {
    position: relative;
  }
  .list {
    position: absolute;
    z-index: 5;
    top: 100%;
    left: 0;
    display: grid;
    min-width: 160px;
    padding: 4px 0;
    background: var(--surface);
    box-shadow: 0 8px 24px #0006;
  }
  .list button {
    justify-content: flex-start;
    padding: 0 14px;
  }
  aside {
    display: flex;
    flex-direction: column;
    min-height: 0;
    background: var(--surface);
  }
  .left {
    grid-area: left;
    position: relative;
    --button: var(--ground);
  }
  .right {
    --button: var(--ground);
    grid-area: right;
  }
  .tabs {
    display: flex;
  }
  .tabs button {
    flex: 1;
    min-height: 34px;
  }
  .tabs button[aria-selected="true"] {
    background: var(--chosen);
    color: var(--on-chosen);
  }
  .scroll {
    flex: 1;
    min-height: 0;
    overflow-y: auto;
  }
  .padded {
    padding: 12px 16px;
  }
  main {
    grid-area: main;
    display: grid;
    grid-template: auto minmax(0, 1fr) auto / minmax(0, 1fr);
    min-width: 0;
  }
  main > :global(.area) {
    grid-row: 2;
  }
  .bar {
    grid-row: 1;
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 8px;
    padding: 8px 12px;
    background: var(--accent);
    color: var(--on-accent);
  }
  .bar button {
    background: var(--ink);
    color: var(--paper);
  }
  footer {
    grid-row: 3;
    container-type: inline-size;
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 4px;
    padding: 6px 12px;
    background: var(--side);
  }
  .zooms {
    display: flex;
    flex: none;
    align-items: center;
  }
  footer .zooms {
    margin-left: auto;
  }
  .zoom {
    min-width: 48px;
    text-align: center;
    font-variant-numeric: tabular-nums;
  }
  .end {
    justify-content: flex-end;
  }
  dl {
    display: grid;
    grid-template-columns: auto 1fr;
    gap: 8px 16px;
    margin: 0;
  }
  dt {
    font-weight: 600;
  }
  dd {
    margin: 0;
  }
</style>
