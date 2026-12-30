<script lang="ts">
  /** The layers and the items of the scene, the closest to the viewer first. */
  import type { Item, Layer } from "../shared/scene.ts";
  import type { Editor } from "./editor.svelte.ts";
  import Icon from "./Icon.svelte";
  import * as items from "./items.ts";
  import { t } from "./language.ts";
  import { rowsOf, type Target } from "./layers.ts";

  const { editor }: { editor: Editor } = $props();

  let renaming = $state<string>();
  /** Where what is being dragged would go. */
  let target = $state.raw<Target>();
  /** What is being dragged, and where the pointer is. */
  let dragged = $state.raw<{ line: Line; x: number; y: number }>();
  let folded = $state.raw<ReadonlySet<string>>(new Set());
  let list: HTMLElement;

  interface Line {
    id: string;
    name: string;
    /** For a layer, and not for what it holds. */
    layer?: Layer;
    item?: Item;
    /** The layer that holds the item. */
    holder?: Layer | undefined;
  }

  const rows = $derived(editor.scene ? rowsOf(editor.scene).toReversed() : []);
  const lines = $derived(
    rows.flatMap(({ layer, items }): Line[] => {
      const held = items.toReversed().map((item) => ({
        id: item.id,
        name: editor.titleOf(item),
        item,
        holder: layer,
      }));
      if (!layer) return held;
      return [{ id: layer.id, name: layer.name, layer }, ...(folded.has(layer.id) ? [] : held)];
    }),
  );
  const isEmpty = (layer: Layer) => rows.find(({ id }) => id === layer.id)?.items.length === 0;

  /** The line under which something dropped behind the target would go. */
  const last = $derived(
    target?.where === "behind"
      ? lines.findLast(({ id, holder }) => id === target?.id || holder?.id === target?.id)?.id
      : undefined,
  );

  const only = (id: string) => new Set([id]);

  function set({ id, layer }: Line, change: Pick<Partial<Item>, "name" | "hidden" | "locked">) {
    if (layer) editor.editLayer(id, change as Partial<Layer>);
    else editor.changeItems((all) => items.edit(all, only(id), (one) => ({ ...one, ...change })));
  }

  function rename(line: Line, text: string) {
    if (renaming !== line.id) return;
    renaming = undefined;
    const name = text.trim().slice(0, 100) || undefined;
    // A layer has no other name to go back to.
    if (name !== (line.layer ?? line.item)?.name && (name || !line.layer)) set(line, { name });
  }

  function fold(id: string, closed = !folded.has(id)) {
    folded = closed ? folded.union(only(id)) : folded.difference(only(id));
  }

  function click(event: MouseEvent, { id, layer }: Line) {
    if (layer) editor.selectLayer(id);
    else if (event.shiftKey) {
      // From the last selected one to this one.
      const ids = lines.filter(({ item }) => item).map((line) => line.id);
      const from = ids.findIndex((one) => editor.selection.has(one));
      const to = ids.indexOf(id);
      const range = from < 0 ? [id] : ids.slice(Math.min(from, to), Math.max(from, to) + 1);
      editor.select([...editor.selection, ...range]);
    } else if (event.ctrlKey || event.metaKey) editor.toggle(id);
    else editor.select([id]);
  }

  /** What is at this height, from what each line covers. */
  function targetAt(y: number, moved: Line): Target | undefined {
    const boxes = new Map(
      [...list.querySelectorAll<HTMLElement>("[data-id]")].map((row) => [
        row.dataset.id as string,
        row.getBoundingClientRect(),
      ]),
    );
    const end = lines.at(-1);
    if (!end) return undefined;
    if (y > (boxes.get(end.id)?.bottom ?? 0)) {
      return { id: end.holder?.id ?? end.id, where: "behind" };
    }
    const over = lines.find(({ id }) => y < (boxes.get(id)?.bottom ?? 0)) ?? end;
    const box = boxes.get(over.id) as DOMRect;
    if (moved.layer) {
      // Next to a whole layer, never inside.
      const id = over.holder?.id ?? over.id;
      const lowest = lines.findLast((line) => line.id === id || line.holder?.id === id) ?? over;
      const middle = ((boxes.get(id)?.top ?? 0) + (boxes.get(lowest.id)?.bottom ?? 0)) / 2;
      return { id, where: y < middle ? "front" : "behind" };
    }
    if (over.layer) return { id: over.id, where: y < box.top + box.height / 3 ? "front" : "into" };
    return { id: over.id, where: y < box.top + box.height / 2 ? "front" : "behind" };
  }

  function press(start: PointerEvent, line: Line) {
    if (start.button !== 0 || renaming) return;
    const row = start.currentTarget as HTMLElement;
    const controller = new AbortController();
    const { signal } = controller;
    let scrolling: ReturnType<typeof setInterval> | undefined;
    const move = (event: PointerEvent) => {
      if (!dragged && Math.abs(event.clientY - start.clientY) < 5) return;
      if (!dragged) {
        row.setPointerCapture(event.pointerId);
        scrolling = setInterval(scroll, 16);
      }
      dragged = { line, x: event.clientX, y: event.clientY };
      target = targetAt(event.clientY, line);
    };
    /** Near the top or the bottom, the rest of the list comes. */
    const scroll = () => {
      const area = list.closest(".scroll");
      if (!area || !dragged) return;
      const { top, bottom } = area.getBoundingClientRect();
      const { y } = dragged;
      const step = y < top + 28 ? -8 : y > bottom - 28 ? 8 : 0;
      if (step === 0) return;
      area.scrollTop += step;
      target = targetAt(y, line);
    };
    const end = (dropped: boolean) => {
      controller.abort();
      clearInterval(scrolling);
      const to = dropped ? target : undefined;
      const moved = dragged !== undefined;
      target = undefined;
      dragged = undefined;
      // The click that follows would select something else.
      if (moved) row.addEventListener("click", (event) => event.stopImmediatePropagation(), { capture: true, once: true });
      if (!to) return;
      if (line.layer) {
        editor.dropLayer(line.id, to);
        setTimeout(() => editor.selectLayer(line.id));
      } else {
        const ids = held(line);
        editor.dropItems(ids, to);
        if (to.where === "into") fold(to.id, false);
        setTimeout(() => editor.select(ids));
      }
    };
    window.addEventListener("pointermove", move, { signal });
    window.addEventListener("pointerup", () => end(true), { signal });
    window.addEventListener("pointercancel", () => end(false), { signal });
    window.addEventListener(
      "keydown",
      (event) => {
        if (event.key !== "Escape" || !dragged) return;
        event.preventDefault();
        event.stopPropagation();
        end(false);
      },
      { signal, capture: true },
    );
  }

  /** What moves with this item: the others that are selected too. */
  const held = ({ id }: Line) => (editor.selection.has(id) ? editor.selection : only(id));

  /** Says in words where it would go, for items: layers are never inside another. */
  const destination = $derived.by(() => {
    if (!dragged || dragged.line.layer || !target) return "";
    const over = lines.find(({ id }) => id === target?.id);
    const layer = target.where === "into" ? over?.layer : over?.holder;
    if (layer) return t("insideOf", { name: layer.name });
    return dragged.line.holder ? t("outside") : "";
  });
  const moving = (line: Line) =>
    dragged !== undefined &&
    (dragged.line.layer ? [line.id, line.holder?.id].includes(dragged.line.id) : !line.layer && held(dragged.line).has(line.id));
</script>

<button class="new quiet" onclick={() => editor.addLayer()}><Icon name="plus" /> {t("newLayer")}</button>
{#if lines.length > 1}<p class="soft help">{t("layersHelp")}</p>{/if}

<ul bind:this={list} class={{ dragging: dragged }} aria-label={t("layers")}>
  {#each lines as line (line.id)}
    {const { id, name, layer, item, holder } = $derived(line)}
    {const own = $derived(layer ?? item)}
    {const status = $derived(item && editor.statuses[id])}
    <li
      data-id={id}
      class={[
        layer && "layer",
        holder && "held",
        (layer ? editor.layer?.id === id : editor.selection.has(id)) && "selected",
        (own?.hidden || holder?.hidden) && "hidden",
        item?.group && "grouped",
        target?.id === id && target.where,
        last === id && ["behind", !layer && target?.id !== id && "outside"],
        moving(line) && "moving",
      ]}
    >
      {#if layer}
        <button
          class="fold quiet"
          title={folded.has(id) ? t("open") : t("fold")}
          aria-label="{folded.has(id) ? t('open') : t('fold')}: {name}"
          aria-expanded={!folded.has(id)}
          onclick={() => fold(id)}
        >
          <Icon name="chevron" />
        </button>
      {/if}
      {#if renaming === id}
        <!-- svelte-ignore a11y_autofocus -->
        <input
          type="text"
          autofocus
          maxlength="100"
          aria-label={t("rename")}
          value={name}
          onfocus={(event) => event.currentTarget.select()}
          onblur={(event) => rename(line, event.currentTarget.value)}
          onkeydown={(event) => {
            if (event.key === "Enter") event.currentTarget.blur();
            if (event.key === "Escape") renaming = undefined;
          }}
        />
      {:else}
        <button
          class="name quiet"
          title={name}
          aria-pressed={layer ? editor.layer?.id === id : editor.selection.has(id)}
          onpointerdown={(event) => press(event, line)}
          onclick={(event) => click(event, line)}
          ondblclick={() => (renaming = id)}
        >
          <span class="grip" aria-hidden="true" title={t("dragToMove")}><Icon name="grip" /></span>
          <span class="text">{name}</span>
          {#if status?.is === "missing" || status?.is === "failed"}
            <span class="problem" title={status.is === "missing" ? t("missing") : status.message}>
              <Icon name="warning" />
            </span>
          {/if}
          {#if own?.during}
            <span class="soft moments" title="{t('visible')}: {own.during.map((one) => t(one)).join(', ')}{own.viewer ? ` (${t(own.viewer)})` : ''}">
              <Icon name="clock" />
            </span>
          {/if}
          {#if own?.viewer}<span class={["soft viewer", own.during && "spare"]} title="{t('seenAs')}: {t(own.viewer)}">{t(own.viewer)}</span>{/if}
        </button>
      {/if}
      <button
        class={["quiet", !own?.locked && "faint"]}
        title={own?.locked ? t("unlock") : t("lock")}
        aria-label="{own?.locked ? t('unlock') : t('lock')}: {name}"
        onclick={() => set(line, { locked: !own?.locked || undefined })}
      >
        <Icon name={own?.locked ? "lock" : "unlock"} />
      </button>
      <button
        class={["quiet", !own?.hidden && "faint"]}
        title={own?.hidden ? t("show") : t("hide")}
        aria-label="{own?.hidden ? t('show') : t('hide')}: {name}"
        onclick={() => set(line, { hidden: !own?.hidden || undefined })}
      >
        <Icon name={own?.hidden ? "eyeOff" : "eye"} />
      </button>
    </li>
    {#if layer && isEmpty(layer) && !folded.has(id)}
      <li class="empty held soft">{t("emptyLayer")}</li>
    {/if}
  {:else}
    <li class="empty soft">{t("noLayer")}</li>
  {/each}
</ul>

{#if dragged}
  {const { line, x, y } = $derived(dragged)}
  {const others = $derived(line.layer ? 0 : held(line).size - 1)}
  <div class="ghost" style:left="{x + 12}px" style:top="{y + 8}px">
    <strong>{line.name}{others > 0 ? ` + ${others}` : ""}</strong>
    {#if destination}<span>{destination}</span>{/if}
  </div>
{/if}

<style>
  ul {
    container-type: inline-size;
    margin: 0 -8px;
    padding: 0;
    list-style: none;
  }
  li {
    position: relative;
    display: flex;
    align-items: center;
    border-radius: 8px;
  }
  li:not(.empty):hover {
    background: var(--raised);
  }
  .selected,
  .selected:hover {
    background: color-mix(in srgb, var(--accent) 25%, transparent) !important;
  }
  .grouped {
    border-left: 3px solid var(--line);
    padding-left: 5px;
  }
  .held {
    margin-left: 22px;
  }
  .layer .name {
    font-weight: 600;
  }
  /* Where it would go: a line between two others, or a frame around a layer. */
  .front::before,
  .behind::before {
    content: "";
    position: absolute;
    z-index: 1;
    left: 0;
    right: 0;
    height: 4px;
    border-radius: 2px;
    background: var(--accent);
    pointer-events: none;
  }
  .front::before {
    top: -2px;
  }
  .behind::before {
    bottom: -2px;
  }
  /* Under a whole layer, and not in it. */
  .outside::before {
    left: -22px;
  }
  .into {
    box-shadow: inset 0 0 0 2px var(--accent);
    background: color-mix(in srgb, var(--accent) 25%, transparent);
  }
  .moving {
    opacity: 0.4;
  }
  .dragging,
  .dragging .name {
    cursor: grabbing;
  }
  .ghost {
    position: fixed;
    z-index: 10;
    display: grid;
    max-width: 260px;
    padding: 6px 10px;
    border-radius: 8px;
    background: var(--text);
    color: var(--ground);
    box-shadow: 0 6px 16px #0005;
    pointer-events: none;
  }
  .ghost strong {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    font-weight: 600;
  }
  .help {
    margin: 0 0 8px;
    font-size: 13px;
  }
  .grip {
    flex: none;
    display: flex;
    color: var(--soft);
    cursor: grab;
  }
  .dragging .grip {
    cursor: grabbing;
  }
  .new {
    margin: 0 -8px 8px;
    padding-left: 8px;
  }
  .layer {
    padding-left: 0;
  }
  .fold {
    min-width: 0;
    padding: 0 4px;
  }
  .fold[aria-expanded="true"] :global(svg) {
    transform: rotate(90deg);
  }
  .viewer {
    flex: none;
    font-size: 12px;
  }
  /* The clock says it too: names come first. */
  @container (max-width: 300px) {
    .spare {
      display: none;
    }
  }
  .moments {
    display: flex;
    flex: none;
  }
  .name {
    flex: 1;
    min-width: 0;
    justify-content: flex-start;
    touch-action: none;
  }
  .name:hover:not(:disabled),
  li button.quiet:hover:not(:disabled) {
    background: none;
  }
  .text {
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .hidden .name {
    opacity: 0.5;
  }
  .problem {
    display: flex;
    color: var(--danger);
  }
  /* They leave their place to the name until the line is pointed at. */
  @media (hover: hover) {
    li:not(:hover, :has(:focus-visible)) .faint {
      width: 0;
      min-width: 0;
      border: 0;
      overflow: hidden;
    }
  }
  .faint {
    opacity: 0.6;
  }
  .empty {
    padding: 8px;
  }
  .empty.held {
    padding-top: 2px;
  }
</style>
