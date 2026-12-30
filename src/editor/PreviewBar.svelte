<script lang="ts">
  /** What the scene is shown with: the game, one moment, or a goal from start to end. */
  import { moments, viewers, type Moment, type Viewer } from "../shared/scene.ts";
  import type { Editor } from "./editor.svelte.ts";
  import Icon from "./Icon.svelte";
  import { t } from "./language.ts";

  const { editor, ongoal }: { editor: Editor; ongoal: () => void } = $props();

  const real = $derived(editor.source === "game" && !editor.playing);
  /** Shorter than elsewhere: they are side by side. */
  const shorts = { replay: "replayShort", ended: "endedShort", waiting: "waitingShort", paused: "pausedShort" } as const;
  const short = (moment: Moment) => t(moment in shorts ? shorts[moment as keyof typeof shorts] : moment);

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
  <div class="moments" role="group" aria-label={t("moment")}>
    {#each moments as moment (moment)}
      <!-- With the game, it only tells where the match is. -->
      <button
        class={["choice", real && editor.now.moment === moment && "now"]}
        aria-pressed={!real && editor.now.moment === moment}
        title={t(moment)}
        onclick={() => editor.watch(moment)}
      >
        {short(moment)}
      </button>
    {/each}
  </div>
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
    gap: 2px;
    padding: 2px;
    border-radius: 10px;
    background: var(--raised);
  }
  /* Everything stays on one line. */
  .choice {
    padding: 0 7px;
  }
  .moments .choice {
    min-height: 28px;
    border-color: transparent;
    background: none;
    color: var(--soft);
  }
  .choice[aria-pressed="true"],
  .moments .choice[aria-pressed="true"] {
    border-color: transparent;
    background: var(--accent);
    color: var(--on-accent);
    font-weight: 600;
  }
  @container (max-width: 1080px) {
    .play span {
      display: none;
    }
    .choice {
      padding: 0 3px;
    }
  }
  .moments .now {
    border-color: var(--accent);
    color: var(--text);
  }
</style>
