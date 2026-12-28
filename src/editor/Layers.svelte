<script lang="ts">
  /** Every item of the scene, the closest to the viewer first. */
  import type { Item } from "../shared/scene.ts";
  import type { Editor } from "./editor.svelte.ts";
  import Icon from "./Icon.svelte";
  import * as items from "./items.ts";
  import { t } from "./language.ts";

  const { editor }: { editor: Editor } = $props();

  let renaming = $state<string>();
  /** The item that those being dragged will be in front of; "" for the very back. */
  let target = $state<string>();
  let list: HTMLElement;

  const layers = $derived((editor.scene?.items ?? []).toReversed());

  const only = (item: Item) => new Set([item.id]);
  function set(item: Item, change: Partial<Item>) {
    editor.changeItems((all) => items.edit(all, only(item), (one) => ({ ...one, ...change })));
  }

  function rename(item: Item, name: string) {
    if (renaming !== item.id) return;
    renaming = undefined;
    const next = name.trim().slice(0, 100) || undefined;
    if (next !== item.name) set(item, { name: next });
  }

  function click(event: MouseEvent, item: Item) {
    if (event.shiftKey) {
      // From the last selected one to this one.
      const ids = layers.map(({ id }) => id);
      const from = ids.findIndex((id) => editor.selection.has(id));
      const to = ids.indexOf(item.id);
      const range = from < 0 ? [item.id] : ids.slice(Math.min(from, to), Math.max(from, to) + 1);
      editor.select([...editor.selection, ...range]);
    } else if (event.ctrlKey || event.metaKey) editor.toggle(item.id);
    else editor.select([item.id]);
  }

  function press(start: PointerEvent, item: Item) {
    if (start.button !== 0 || renaming) return;
    const row = start.currentTarget as HTMLElement;
    const controller = new AbortController();
    const { signal } = controller;
    const move = (event: PointerEvent) => {
      if (Math.abs(event.clientY - start.clientY) < 5 && target === undefined) return;
      row.setPointerCapture(event.pointerId);
      const rows = [...list.children] as HTMLElement[];
      const next = rows.find((one) => {
        const { top, height } = one.getBoundingClientRect();
        return event.clientY < top + height / 2;
      });
      target = next?.dataset.id ?? "";
    };
    const end = () => {
      controller.abort();
      if (target === undefined) return;
      const moved = editor.selection.has(item.id) ? editor.selection : only(item);
      // The list goes from front to back, the scene from back to front.
      const below = target;
      target = undefined;
      editor.changeItems((all) => {
        const next = items.moveBefore(all.toReversed(), moved, below || undefined).toReversed();
        return next.every((one, index) => one === all[index]) ? all : next;
      });
      row.addEventListener("click", (event) => event.stopImmediatePropagation(), { capture: true, once: true });
      setTimeout(() => editor.select(moved));
    };
    window.addEventListener("pointermove", move, { signal });
    window.addEventListener("pointerup", end, { signal });
    window.addEventListener("pointercancel", () => ((target = undefined), end()), { signal });
  }
</script>

<ul bind:this={list} class={[target === "" && "last"]} aria-label={t("layers")}>
  {#each layers as item (item.id)}
    {const status = $derived(editor.statuses[item.id])}
    <li
      data-id={item.id}
      class={[
        editor.selection.has(item.id) && "selected",
        item.hidden && "hidden",
        item.group && "grouped",
        target === item.id && "target",
      ]}
    >
      {#if renaming === item.id}
        <!-- svelte-ignore a11y_autofocus -->
        <input
          type="text"
          autofocus
          maxlength="100"
          aria-label={t("rename")}
          value={editor.titleOf(item)}
          onfocus={(event) => event.currentTarget.select()}
          onblur={(event) => rename(item, event.currentTarget.value)}
          onkeydown={(event) => {
            if (event.key === "Enter") event.currentTarget.blur();
            if (event.key === "Escape") renaming = undefined;
          }}
        />
      {:else}
        <button
          class="name quiet"
          aria-pressed={editor.selection.has(item.id)}
          onpointerdown={(event) => press(event, item)}
          onclick={(event) => click(event, item)}
          ondblclick={() => (renaming = item.id)}
        >
          <span>{editor.titleOf(item)}</span>
          {#if status?.is === "missing" || status?.is === "failed"}
            <span class="problem" title={status.is === "missing" ? t("missing") : status.message}>
              <Icon name="warning" />
            </span>
          {/if}
        </button>
      {/if}
      <button
        class={["quiet", !item.locked && "faint"]}
        title={item.locked ? t("unlock") : t("lock")}
        aria-label="{item.locked ? t('unlock') : t('lock')}: {editor.titleOf(item)}"
        onclick={() => set(item, { locked: !item.locked || undefined })}
      >
        <Icon name={item.locked ? "lock" : "unlock"} />
      </button>
      <button
        class={["quiet", !item.hidden && "faint"]}
        title={item.hidden ? t("show") : t("hide")}
        aria-label="{item.hidden ? t('show') : t('hide')}: {editor.titleOf(item)}"
        onclick={() => set(item, { hidden: !item.hidden || undefined })}
      >
        <Icon name={item.hidden ? "eyeOff" : "eye"} />
      </button>
    </li>
  {:else}
    <li class="empty soft">{t("noLayer")}</li>
  {/each}
</ul>

<style>
  ul {
    margin: 0 -8px;
    padding: 0;
    list-style: none;
  }
  li {
    display: flex;
    align-items: center;
    padding-left: 8px;
    border-radius: 8px;
    box-shadow: 0 0 0 0 transparent;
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
    padding-left: 13px;
  }
  .target {
    box-shadow: 0 -2px 0 var(--accent);
  }
  .last {
    box-shadow: 0 2px 0 var(--accent);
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
  .name span:first-child {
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
  .faint {
    opacity: 0;
  }
  li:hover .faint,
  .faint:focus-visible {
    opacity: 0.6;
  }
  .empty {
    padding: 8px;
  }
</style>
