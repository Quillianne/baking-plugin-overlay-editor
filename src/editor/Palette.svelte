<script lang="ts">
  /** The elements that can be added, by a click or by dragging them. */
  import type { Offer } from "../stage/stage.ts";
  import { familyOf, offerKey } from "../shared/variants.ts";
  import type { Editor } from "./editor.svelte.ts";
  import type { Point } from "./geometry.ts";
  import { byPlugin } from "./groups.ts";
  import { inLanguage, t } from "./language.ts";

  interface Props {
    editor: Editor;
    zoom: number;
    pointAt: (event: PointerEvent) => Point | undefined;
  }
  const { editor, zoom, pointAt }: Props = $props();

  let search = $state("");
  let dragged = $state.raw<{ offer: Offer; x: number; y: number }>();

  /** Without accents, so that « equipe » finds « Équipe ». */
  const plain = (text: string) =>
    text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

  // svelte-ignore state_referenced_locally
  const own = editor.baking.plugin;
  const wanted = $derived(plain(search.trim()));
  /** Plugins whose elements the user does not want to see. */
  let closed = $state.raw<ReadonlySet<string>>(new Set());

  const matches = ({ plugin, pluginName = "", entry }: Offer) =>
    plain(
      [inLanguage(entry.title), inLanguage(entry.description ?? ""), plugin, pluginName].join(" "),
    ).includes(wanted);
  /** Variants are chosen on their element, which a search for them must find. */
  const found = $derived(
    editor.offers.filter(
      (offer) =>
        !editor.variants.has(offer) && familyOf(offerKey(offer), editor.offers).some(matches),
    ),
  );
  const groups = $derived(byPlugin(found, own));

  function toggle(plugin: string) {
    const next = new Set(closed);
    if (!next.delete(plugin)) next.add(plugin);
    closed = next;
  }

  function press(start: PointerEvent, offer: Offer) {
    if (start.button !== 0) return;
    const card = start.currentTarget as HTMLElement;
    card.setPointerCapture(start.pointerId);
    const controller = new AbortController();
    const { signal } = controller;
    const end = () => {
      controller.abort();
      dragged = undefined;
    };
    card.addEventListener(
      "pointermove",
      (event) => {
        const far = Math.hypot(event.clientX - start.clientX, event.clientY - start.clientY) > 5;
        if (far || dragged) dragged = { offer, x: event.clientX, y: event.clientY };
      },
      { signal },
    );
    card.addEventListener(
      "pointerup",
      (event) => {
        const at = dragged && pointAt(event);
        if (at) editor.add(offer, { x: Math.round(at.x), y: Math.round(at.y) });
        // The click that follows would add another one.
        if (dragged) card.addEventListener("click", (e) => e.stopImmediatePropagation(), { capture: true, once: true });
        end();
      },
      { signal },
    );
    card.addEventListener("lostpointercapture", end, { signal });
    window.addEventListener("keydown", ({ key }) => key === "Escape" && end(), { signal });
  }
</script>

<div class="palette">
  <input type="search" placeholder={t("search")} aria-label={t("search")} bind:value={search} />
  {#each groups as { plugin, name, offers } (plugin)}
    <!-- What is searched for is never hidden. -->
    {const open = $derived(wanted !== "" || !closed.has(plugin))}
    <section aria-label={plugin === own ? t("basics") : name}>
      <h3>
        <button class="quiet" aria-expanded={open} disabled={wanted !== ""} onclick={() => toggle(plugin)}>
          <span class="name">{plugin === own ? t("basics") : name}</span>
          <span class={["arrow", open && "open"]} aria-hidden="true"></span>
        </button>
      </h3>
      {#if open}
        <div class="cards">
          {#each offers as offer (offer.entry.id)}
            <button
              title={offer.entry.description && inLanguage(offer.entry.description)}
              onpointerdown={(event) => press(event, offer)}
              onclick={() => editor.add(offer)}
            >
              {#if offer.entry.icon}
                <img src={offer.baseUrl + offer.entry.icon} alt="" draggable="false" />
              {:else}
                <span class="initial" aria-hidden="true">{inLanguage(offer.entry.title).slice(0, 1)}</span>
              {/if}
              <span class="title">{inLanguage(offer.entry.title)}</span>
            </button>
          {/each}
        </div>
      {/if}
    </section>
  {:else}
    <p class="soft">{t("noElement")}</p>
  {/each}
</div>

{#if dragged}
  <div
    class="ghost"
    style:left="{dragged.x}px"
    style:top="{dragged.y}px"
    style:width="{dragged.offer.entry.size.width * zoom}px"
    style:height="{dragged.offer.entry.size.height * zoom}px"
  ></div>
{/if}

<style>
  .palette {
    display: grid;
    gap: 12px;
  }
  h3 button {
    justify-content: space-between;
    width: 100%;
    padding: 4px;
    font: inherit;
    color: inherit;
    text-align: left;
  }
  h3 button:disabled {
    opacity: 1;
  }
  .name {
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .arrow {
    flex: none;
    width: 7px;
    height: 7px;
    margin: 0 4px;
    border: solid currentColor;
    border-width: 0 1.5px 1.5px 0;
    transform: rotate(-45deg);
  }
  .arrow.open {
    transform: rotate(45deg);
  }
  button:disabled .arrow {
    visibility: hidden;
  }
  .cards {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(88px, 1fr));
    gap: 8px;
    margin-top: 4px;
  }
  .cards button {
    flex-direction: column;
    min-width: 0;
    padding: 12px 6px;
    white-space: normal;
    touch-action: none;
  }
  img,
  .initial {
    width: 28px;
    height: 28px;
  }
  .initial {
    font: 600 24px/28px "Barlow Condensed", system-ui, sans-serif;
    color: var(--soft);
  }
  .title {
    max-width: 100%;
    line-height: 1.2;
    overflow-wrap: anywhere;
  }
  .ghost {
    position: fixed;
    z-index: 10;
    transform: translate(-50%, -50%);
    pointer-events: none;
    border: 1.5px dashed var(--select);
    border-radius: 4px;
    background: color-mix(in srgb, var(--select) 20%, transparent);
  }
</style>
