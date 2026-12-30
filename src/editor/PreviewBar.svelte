<script lang="ts">
  /** What the scene is shown with: the game, one moment, or a goal from start to end. */
  import { moments, type Moment } from "../shared/scene.ts";
  import type { Editor } from "./editor.svelte.ts";
  import Icon from "./Icon.svelte";
  import { t } from "./language.ts";

  const { editor, ongoal }: { editor: Editor; ongoal: () => void } = $props();

  const real = $derived(editor.source === "game" && !editor.playing);
  /** Shorter than elsewhere: they are side by side. */
  const short = (moment: Moment) =>
    moment === "replay" ? t("replayShort") : moment === "ended" ? t("endedShort") : t(moment);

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
  <div class="moments">
    {#each moments as moment (moment)}
      <!-- With the game, it only tells where the match is. -->
      <button
        class={["choice", real && editor.moment === moment && "now"]}
        aria-pressed={!real && editor.moment === moment}
        title={t(moment)}
        onclick={() => editor.watch(moment)}
      >
        {short(moment)}
      </button>
    {/each}
  </div>
  <button class="play" title={t("tryGoalHelp")} aria-pressed={editor.playing} onclick={play}>
    <Icon name={editor.playing ? "stop" : "play"} />
    {editor.playing ? t("stop") : t("tryGoal")}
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
    gap: 8px;
  }
  .moments {
    gap: 2px;
    padding: 2px;
    border-radius: 10px;
    background: var(--raised);
  }
  .choice {
    padding: 0 10px;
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
  .moments .now {
    border-color: var(--accent);
    color: var(--text);
  }
</style>
