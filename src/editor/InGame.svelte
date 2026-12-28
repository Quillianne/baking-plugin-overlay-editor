<script lang="ts">
  /**
   * Moves the elements of one scene above the game. The window is transparent and
   * has the size of the game, and the scene is where the player sees it.
   */
  import type { Baking } from "@bakingcore/sdk";
  import Canvas from "./Canvas.svelte";
  import { Editor } from "./editor.svelte.ts";
  import Icon from "./Icon.svelte";
  import { shortcut } from "./keys.ts";
  import { t } from "./language.ts";
  import { View } from "./view.svelte.ts";

  const { baking, scene }: { baking: Baking; scene: string } = $props();
  // Neither changes as long as the page is open. The app can close it at any
  // time, so each change is saved at once.
  // svelte-ignore state_referenced_locally
  const editor = new Editor(baking, { only: scene, saveAfter: 0 });
  const view = new View({ margin: 0, largest: Infinity });

  // The match in progress or, in the menus, an example.
  // svelte-ignore state_referenced_locally
  const stop = baking.game.onState(({ match }) => {
    editor.source = match ? "game" : "playing";
  }, { maxRate: 1 });
  $effect(() => stop);

  let warned = false;
  async function done() {
    await editor.flush();
    // The first time, the bar says what is not saved instead of closing.
    if (editor.saving.is === "saved" || warned) window.close();
    warned = true;
  }
  $effect(() => {
    // Nothing to edit: the scene was deleted.
    if (editor.loaded && !editor.scenes.some(({ id }) => id === scene)) window.close();
  });

  /** At the bottom, unless this is where the selection is. */
  const above = $derived.by(() => {
    const box = editor.bounds;
    return box !== undefined && view.toScreen({ x: 0, y: box.y + box.height }).y > view.height - 90;
  });
  const saving = $derived(editor.saving);

  function keydown(event: KeyboardEvent) {
    if (event.defaultPrevented) return;
    if (event.key === "Escape") {
      event.preventDefault();
      void done();
      return;
    }
    const action = shortcut(editor, event);
    if (!action) return;
    event.preventDefault();
    action();
  }
</script>

<svelte:window onkeydown={keydown} onpagehide={() => void editor.flush()} />

<Canvas {editor} {view} renewed={0} fixed />

{#if editor.scene}
  <div class={["bar", above && "above"]}>
    {#if saving.is === "conflict"}
      <span role="alert">{t("changedElsewhere")}</span>
      <button onclick={() => editor.keepMine()}>{t("keepMine")}</button>
      <button onclick={() => editor.reload()}>{t("takeOther")}</button>
    {:else if saving.is === "failed"}
      <span role="alert">{t("notSaved", { reason: saving.reason })}</span>
      <button onclick={() => editor.flush()}>{t("retry")}</button>
    {:else}
      <span>{t("inGameHelp")}</span>
      <button class="quiet" title={t("undo")} aria-label={t("undo")} disabled={!editor.canUndo} onclick={() => editor.undo()}><Icon name="undo" /></button>
      <button class="quiet" title={t("redo")} aria-label={t("redo")} disabled={!editor.canRedo} onclick={() => editor.redo()}><Icon name="redo" /></button>
    {/if}
    <button class="main" onclick={done}>{t("done")}</button>
  </div>
{/if}

<style>
  :global(html.in-game),
  :global(html.in-game body) {
    background: transparent;
  }
  .bar {
    position: fixed;
    bottom: 24px;
    left: 50%;
    display: flex;
    align-items: center;
    gap: 8px;
    max-width: calc(100vw - 32px);
    padding: 8px 8px 8px 16px;
    transform: translateX(-50%);
    border: 1px solid var(--line);
    border-radius: 12px;
    background: var(--surface);
    box-shadow: 0 8px 24px #0006;
  }
  .above {
    top: 24px;
    bottom: auto;
  }
</style>
