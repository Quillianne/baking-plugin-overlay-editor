<script lang="ts">
  /** Chooses what the scenes on stream show around the matches. */
  import { SCENES } from "../shared/scene.ts";
  import { modes, type Mode } from "../shared/screen.ts";
  import type { Editor } from "./editor.svelte.ts";
  import Icon from "./Icon.svelte";
  import { language, t } from "./language.ts";

  const {
    editor,
    attempt,
  }: { editor: Editor; attempt: (action: () => Promise<unknown>) => Promise<void> } = $props();

  let open = $state(false);
  let minutes = $state(5);
  let root: HTMLElement;

  const { mode, until } = $derived(editor.screen);
  const name = (one: Mode) => (one === "waiting" ? t("waitingShort") : t(one));
  const time = $derived(
    until !== null && new Date(until).toLocaleTimeString(language, { hour: "2-digit", minute: "2-digit" }),
  );

  const choose = (screen: Mode) =>
    attempt(() => editor.baking.call(`${SCENES}/chooseScreen`, { screen }));
  const count = (to: number | null) =>
    attempt(() => editor.baking.call(`${SCENES}/setCountdown`, { until: to }));
</script>

<svelte:window
  onpointerdown={({ target }) => {
    if (!root?.contains(target as Node)) open = false;
  }}
  onkeydown={({ key }) => {
    if (key === "Escape") open = false;
  }}
/>

<div class="screen" bind:this={root}>
  <button title={t("onAirHelp")} aria-expanded={open} onclick={() => (open = !open)}>
    <span class="soft">{t("onAir")}</span>
    {name(mode)}
    <Icon name="chevron" />
  </button>
  {#if open}
    <div class="panel" role="group" aria-label={t("onAir")}>
      <div class="modes">
        {#each modes as one (one)}
          <button aria-pressed={mode === one} onclick={() => choose(one)}>{name(one)}</button>
        {/each}
      </div>
      <p class="soft">{mode === "auto" ? t("autoHelp") : t("onAirHelp")}</p>
      {#if time}
        <div class="row">
          <span>{t("countdownUntil", { time })}</span>
          <button onclick={() => count(null)}>{t("stop")}</button>
        </div>
      {:else}
        <form
          class="row"
          onsubmit={(event) => {
            event.preventDefault();
            if (minutes > 0) void count(Date.now() + Math.round(minutes * 60_000));
          }}
        >
          <label>
            {t("countdownFor")}
            <input type="number" min="1" max="600" bind:value={minutes} />
            {t("minutes")}
          </label>
          <button>{t("startCountdown")}</button>
        </form>
      {/if}
    </div>
  {/if}
</div>

<style>
  .screen {
    position: relative;
  }
  .screen > button :global(svg) {
    transform: rotate(90deg);
  }
  .panel {
    position: absolute;
    z-index: 5;
    top: calc(100% + 4px);
    right: 0;
    display: grid;
    gap: 12px;
    width: 360px;
    max-width: 90vw;
    padding: 12px;
    border: 1px solid var(--line);
    border-radius: 12px;
    background: var(--surface);
    box-shadow: 0 8px 24px #0004;
  }
  .modes {
    display: flex;
    gap: 2px;
    padding: 2px;
    border-radius: 10px;
    background: var(--raised);
  }
  .modes button {
    flex: auto;
    justify-content: center;
    padding: 0 6px;
    border-color: transparent;
    background: none;
  }
  .modes button[aria-pressed="true"] {
    background: var(--accent);
    color: var(--on-accent);
    font-weight: 600;
  }
  p {
    margin: 0;
  }
  .row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
  }
  label {
    white-space: nowrap;
    display: flex;
    align-items: center;
    gap: 6px;
  }
  input {
    max-width: 72px;
  }
</style>
