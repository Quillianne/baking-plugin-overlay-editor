<script lang="ts">
  /**
   * The versions of an element, each drawn as the selected item would be. One
   * frame, the page that OBS opens, draws them all behind the buttons.
   */
  import type { FromFrame, ToFrame } from "../scene/preview.ts";
  import type { Item, Scene } from "../shared/scene.ts";
  import { offerKey } from "../shared/variants.ts";
  import type { Offer, Status } from "../stage/stage.ts";
  import type { Editor } from "./editor.svelte.ts";
  import { inLanguage, t } from "./language.ts";
  import { previewAddress } from "./view.svelte.ts";

  interface Props {
    editor: Editor;
    item: Item;
    offers: Offer[];
    disabled: boolean;
  }
  const { editor, item, offers, disabled }: Props = $props();

  /** On screen, in pixels. */
  const TALLEST = 120;
  const PAD = 8;
  const CAPTION = 44;
  const GAP = 8;

  let width = $state(0);
  let frame = $state<HTMLIFrameElement>();
  let ready = $state(false);
  let statuses = $state.raw<Record<string, Status>>({});

  const inside = $derived(Math.max(1, width - 2 * PAD));
  const zoom = $derived(Math.min(1, inside / item.width, TALLEST / item.height));
  const picture = $derived(item.height * zoom + 2 * PAD);
  const pitch = $derived(picture + CAPTION + GAP);

  const shown = $derived(editor.shownBy(item));
  const scene = $derived.by((): Scene => ({
    id: "looks",
    name: "",
    width: Math.max(1, Math.round(width / zoom)),
    height: Math.max(1, Math.round((pitch * offers.length) / zoom)),
    items: offers.map((offer, index) => {
      const key = offerKey(offer);
      const { version, props } = editor.savedAs(item, key) ?? { version: 1, props: {} };
      return {
        id: key,
        plugin: offer.plugin,
        element: offer.entry.id,
        version,
        props,
        x: (width / zoom - item.width) / 2,
        y: (index * pitch + PAD) / zoom,
        width: item.width,
        height: item.height,
      };
    }),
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

<div class="looks" role="group" aria-label={t("appearance")} bind:clientWidth={width}>
  {#each offers as offer (offerKey(offer))}
    {const key = $derived(offerKey(offer))}
    {const status = $derived(statuses[key])}
    <button
      style:height="{pitch - GAP}px"
      aria-pressed={key === shown}
      disabled={disabled || (key !== shown && !editor.definitions[key])}
      title={offer.entry.description && inLanguage(offer.entry.description)}
      onclick={() => key !== shown && editor.wear(key)}
    >
      <span class="picture" style:height="{picture}px"></span>
      <span class="caption" style:height="{CAPTION}px">
        <span class="title">{inLanguage(offer.entry.title)}</span>
        {#if status?.is === "failed"}
          <span class="problem">{t("failed", { message: status.message })}</span>
        {:else}
          <span class="soft">{offer.pluginName}</span>
        {/if}
      </span>
    </button>
  {/each}
  {#await source then src}
    <iframe
      bind:this={frame}
      {src}
      title={t("appearance")}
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
    box-shadow: inset 0 0 0 2px var(--accent);
  }
  .picture {
    display: block;
    margin: 2px 2px 0;
    border-radius: 6px 6px 0 0;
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
    color: var(--danger);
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
