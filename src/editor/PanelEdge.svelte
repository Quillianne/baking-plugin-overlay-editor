<script lang="ts">
  /** The edge of the panel on the left, which can be dragged to make room. */
  import { t } from "./language.ts";

  const {
    width,
    min,
    max,
    onresize,
    onend,
  }: {
    width: number;
    min: number;
    max: number;
    /** Without a width, the usual one. */
    onresize: (width?: number) => void;
    onend: () => void;
  } = $props();

  let from = $state<{ x: number; width: number }>();

  const resize = (to: number) => onresize(Math.round(Math.min(max, Math.max(min, to))));

  function keydown(event: KeyboardEvent) {
    const step = { ArrowLeft: -16, ArrowRight: 16 }[event.key];
    if (!step) return;
    // Not for the selected elements.
    event.preventDefault();
    event.stopPropagation();
    resize(width + step);
    onend();
  }
</script>

<!-- A separator that has a value can be focused and moved. -->
<!-- svelte-ignore a11y_no_noninteractive_tabindex, a11y_no_noninteractive_element_interactions -->
<div
  class={["edge", from && "moving"]}
  role="separator"
  tabindex="0"
  aria-orientation="vertical"
  aria-label={t("panelWidth")}
  aria-valuenow={width}
  aria-valuemin={min}
  aria-valuemax={max}
  title={t("panelWidthHelp")}
  onpointerdown={(event) => {
    if (event.button !== 0) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    from = { x: event.clientX, width };
  }}
  onpointermove={(event) => from && resize(from.width + event.clientX - from.x)}
  onlostpointercapture={() => {
    from = undefined;
    onend();
  }}
  ondblclick={() => {
    onresize();
    onend();
  }}
  onkeydown={keydown}
></div>

<style>
  .edge {
    position: absolute;
    z-index: 4;
    top: 0;
    bottom: 0;
    right: -5px;
    width: 9px;
    cursor: col-resize;
    touch-action: none;
  }
  /* Something to hold, always visible. */
  .edge::after {
    content: "";
    position: absolute;
    top: calc(50% - 16px);
    left: 2px;
    width: 5px;
    height: 32px;
    border: 1px solid var(--soft);
    border-radius: 3px;
    background: var(--surface);
  }
  .edge::before {
    content: "";
    position: absolute;
    inset: 0 3px;
  }
  .edge:hover::before,
  .moving::before,
  .edge:hover::after,
  .moving::after {
    background: var(--accent);
  }
</style>
