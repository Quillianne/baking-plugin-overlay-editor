<script lang="ts">
  /** What the scene is shown with: the game, one moment, or a goal from start to end. */
  import { moments, viewers, type Moment, type Viewer } from "../shared/scene.ts";
  import type { Editor } from "./editor.svelte.ts";
  import Icon from "./Icon.svelte";
  import { t } from "./language.ts";

  interface Props {
    editor: Editor;
    /** Without the place for each moment: they are in a list. */
    short: boolean;
    ongoal: () => void;
  }
  const { editor, short, ongoal }: Props = $props();

  const real = $derived(editor.source === "game" && !editor.playing);
  /** Shorter than elsewhere: they are side by side. */
  const shorts = { replay: "replayShort", ended: "endedShort", waiting: "waitingShort", paused: "pausedShort" } as const;
  const nameOf = (moment: Moment) => t(moment in shorts ? shorts[moment as keyof typeof shorts] : moment);

  /** With the game, seeing it as someone else goes back to the example. */
  const see = (viewer: Viewer) => editor.watch(real ? editor.now.moment : editor.chosen.source, viewer);

  function play() {
    if (editor.playing) return editor.watch("playing");
    editor.playing = true;
    ongoal();
  }
</script>

<div class="preview" role="group" aria-label={t("preview")}>
  <button class="choice game" aria-pressed={real} title={t("followGameHelp")} onclick={() => editor.watch("game")}>
    {t("followGame")}
  </button>
  <div class="moments" role="group" aria-label={t("seenAs")}>
    {#each viewers as viewer (viewer)}
      <button
        class={["choice", real && editor.now.viewer === viewer && "now"]}
        aria-pressed={!real && editor.now.viewer === viewer}
        title={t("seenAs")}
        onclick={() => see(viewer)}
      >
        {t(viewer)}
      </button>
    {/each}
  </div>
  {#if short}
    <select
      aria-label={t("moment")}
      value={real ? "" : editor.now.moment}
      onchange={(event) => editor.watch(event.currentTarget.value as Moment)}
    >
      <!-- With the game, it only tells where the match is. -->
      {#if real}<option value="" hidden>{nameOf(editor.now.moment)}</option>{/if}
      {#each moments as moment (moment)}<option value={moment}>{nameOf(moment)}</option>{/each}
    </select>
  {:else}
    <div class="moments" role="group" aria-label={t("moment")}>
      {#each moments as moment (moment)}
        <!-- With the game, it only tells where the match is. -->
        <button
          class={["choice", real && editor.now.moment === moment && "now"]}
          aria-pressed={!real && editor.now.moment === moment}
          title={t(moment)}
          onclick={() => editor.watch(moment)}
        >
          {nameOf(moment)}
        </button>
      {/each}
    </div>
  {/if}
  <button class="play" title={t("tryGoalHelp")} aria-label={editor.playing ? t("stop") : t("tryGoal")} aria-pressed={editor.playing} onclick={play}>
    <Icon name={editor.playing ? "stop" : "play"} />
    <span>{editor.playing ? t("stop") : t("tryGoal")}</span>
  </button>
</div>

<style>
  .preview,
  .moments {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 4px;
  }
  .preview {
    gap: 6px;
  }
  .moments {
    gap: 0;
    background: var(--button);
  }
  /* Everything stays on one line. */
  .choice {
    padding: 0 7px;
    font-weight: 500;
  }
  .moments .choice {
    background: none;
  }
  .choice[aria-pressed="true"],
  .moments .choice[aria-pressed="true"] {
    background: var(--chosen);
    color: var(--on-chosen);
  }
  select {
    width: auto;
    border: 0;
    background-color: var(--button);
    font-size: 13px;
    font-weight: 500;
  }
  @container (max-width: 1080px) {
    .play span {
      display: none;
    }
    .choice {
      padding: 0 5px;
    }
  }
  .moments .now {
    box-shadow: inset 0 -2px var(--accent-text);
  }
</style>
