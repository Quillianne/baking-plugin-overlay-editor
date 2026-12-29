<script lang="ts">
  import type { Snippet } from "svelte";

  interface Props {
    title: string;
    wide?: boolean;
    onclose: () => void;
    children: Snippet;
  }
  const { title, wide = false, onclose, children }: Props = $props();

  function open(node: HTMLDialogElement) {
    node.showModal();
  }
</script>

<!-- A click on the dialog itself, and not on its content, is outside the box. -->
<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_noninteractive_element_interactions -->
<dialog
  class={[wide && "wide"]}
  {@attach open}
  aria-label={title}
  {onclose}
  onclick={(event) => event.target === event.currentTarget && event.currentTarget.close()}
>
  <div>
    <h2>{title}</h2>
    {@render children()}
  </div>
</dialog>

<style>
  dialog {
    width: min(480px, calc(100vw - 32px));
    padding: 0;
    border: 1px solid var(--line);
    border-radius: 12px;
    background: var(--surface);
    color: var(--text);
  }
  .wide {
    width: min(860px, calc(100vw - 32px));
  }
  dialog::backdrop {
    background: #0008;
  }
  div {
    display: grid;
    gap: 14px;
    padding: 20px;
  }
</style>
