<script lang="ts">
  /** What the player reads and clicks above the game, besides the elements. */
  import type { Snippet } from "svelte";

  const { above = false, children }: { above?: boolean; children: Snippet } = $props();
</script>

<div class={["bar", above && "above"]}>{@render children()}</div>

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
