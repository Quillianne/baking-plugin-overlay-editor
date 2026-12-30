<script module lang="ts">
  /** One way to show an item. */
  export interface Look {
    title: string;
    note?: string;
    description?: string;
    /** What draws it, as an item is saved. */
    plugin: string;
    element: string;
    version: number;
    props: Record<string, unknown>;
    pressed: boolean;
    /** Unknown until it can be chosen. */
    choose?: () => void;
  }
</script>

<script lang="ts">
  /**
   * The ways to show an element, each drawn as the selected item would be. One
   * frame, the page that OBS opens, draws them all behind the buttons.
   */
  import type { FromFrame, ToFrame } from "../scene/preview.ts";
  import type { Item, Scene } from "../shared/scene.ts";
  import type { Status } from "../stage/stage.ts";
  import type { Editor } from "./editor.svelte.ts";
  import { t } from "./language.ts";
  import { previewAddress } from "./view.svelte.ts";

  interface Props {
    editor: Editor;
    item: Item;
    looks: Look[];
    label: string;
    disabled: boolean;
    /** With a short caption, and two side by side unless they are too wide to be seen. */
    small?: boolean;
  }
  const { editor, item, looks, label, disabled, small = false }: Props = $props();

  /** On screen, in pixels. */
  const PAD = 8;
  const GAP = 8;
  const tallest = $derived(small ? 72 : 120);
  const caption = $derived(small ? 28 : 44);
  const columns = $derived(small && item.width < 4 * item.height ? 2 : 1);

  let width = $state(0);
  let frame = $state<HTMLIFrameElement>();
  let ready = $state(false);
  let statuses = $state.raw<Record<string, Status>>({});

  /** From one button to the next. */
  const step = $derived((width + GAP) / columns);
  const inside = $derived(Math.max(1, step - GAP - 2 * PAD));
  const zoom = $derived(Math.min(1, inside / item.width, tallest / item.height));
  const picture = $derived(item.height * zoom + 2 * PAD);
  const pitch = $derived(picture + caption + GAP);

  const scene = $derived.by((): Scene => ({
    id: "looks",
    name: "",
    width: Math.max(1, Math.round(width / zoom)),
    height: Math.max(1, Math.round((pitch * Math.ceil(looks.length / columns)) / zoom)),
    items: looks.map(({ plugin, element, version, props }, index) => ({
      id: String(index),
      plugin,
      element,
      version,
      props,
      x: ((index % columns) * step + (step - GAP) / 2) / zoom - item.width / 2,
      y: (Math.floor(index / columns) * pitch + PAD) / zoom,
      width: item.width,
      height: item.height,
    })),
  }));

  const tell = (message: ToFrame) => frame?.contentWindow?.postMessage(message, location.origin);
  $effect(() => {
    const listen = ({ source, origin, data }: MessageEvent<FromFrame>) => {
      if (!frame || source !== frame.contentWindow || origin !== location.origin) return;
      if (data.type === "hello") {
        ready = false;
        queueMicrotask(() => (ready = true));
      } else if (data.type === "status") {
        statuses = { ...statuses, [data.item]: data.status };
      } else if (data.type === "definition") {
        // Its settings are needed to choose it.
        editor.heard(data);
      }
    };
    window.addEventListener("message", listen);
    return () => window.removeEventListener("message", listen);
  });
  $effect(() => {
    // The moment of the invented match when elements have the most to show.
    if (ready) tell({ type: "source", source: "goal", viewer: "spectator" });
  });
  $effect(() => {
    if (ready && width > 0) tell({ type: "show", scene });
  });

  const sceneId = $derived(editor.scene?.id);
  const source = $derived(sceneId === undefined ? undefined : previewAddress(editor.baking, sceneId));
</script>

<div class={["looks", small && "small"]} role="group" aria-label={label} style:grid-template-columns="repeat({columns}, 1fr)" bind:clientWidth={width}>
  {#each looks as { title, note, description, pressed, choose }, index (index)}
    {const status = $derived(statuses[index])}
    <button
      style:height="{pitch - GAP}px"
      aria-pressed={pressed}
      disabled={disabled || (!pressed && !choose)}
      title={description}
      onclick={() => !pressed && choose?.()}
    >
      <span class="picture" style:height="{picture}px"></span>
      <span class="caption" style:height="{caption}px">
        <span class="title">{title}</span>
        {#if status?.is === "failed"}
          <span class="problem">{t("failed", { message: status.message })}</span>
        {:else if note}
          <span class="soft">{note}</span>
        {/if}
      </span>
    </button>
  {/each}
  {#await source then src}
    <iframe
      bind:this={frame}
      {src}
      title={label}
      tabindex="-1"
      aria-hidden="true"
      style:width="{scene.width}px"
      style:height="{scene.height}px"
      style:transform="scale({zoom})"
    ></iframe>
  {:catch}
    <!-- The connection was lost: the page comes back by itself. -->
  {/await}
</div>

<style>
  .looks {
    position: relative;
    display: grid;
    gap: 8px;
    overflow: hidden;
  }
  .small .caption {
    padding: 0 8px;
    font-size: 13px;
  }
  button {
    display: block;
    width: 100%;
    padding: 0;
    /* A border would shift the pictures. */
    border: 0;
    box-shadow: inset 0 0 0 1px var(--line);
    overflow: hidden;
    text-align: left;
  }
  button:hover:not(:disabled, [aria-pressed="true"]) {
    box-shadow: inset 0 0 0 1px var(--soft);
  }
  button[aria-pressed="true"] {
    --soft: currentColor;
    box-shadow: inset 0 0 0 2px var(--chosen);
    background: var(--chosen);
    color: var(--on-chosen);
  }
  .picture {
    display: block;
    margin: 2px 2px 0;
    background: #20242b;
    background-clip: content-box;
  }
  .caption {
    display: flex;
    flex-direction: column;
    justify-content: center;
    padding: 0 10px;
    line-height: 1.25;
  }
  .caption span {
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .title {
    font-weight: 600;
  }
  .soft,
  .problem {
    font-size: 12px;
  }
  .problem {
    color: var(--bad);
  }
  iframe {
    position: absolute;
    top: 0;
    left: 0;
    border: 0;
    transform-origin: 0 0;
    pointer-events: none;
    /* As in the scene: with another theme, its background would be opaque. */
    color-scheme: light;
  }
</style>
