<script lang="ts" module>
  const paths = {
    plus: "M12 5v14M5 12h14",
    minus: "M5 12h14",
    fit: "M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5",
    undo: "M9 14 4 9l5-5M4 9h10a6 6 0 0 1 0 12h-3",
    redo: "m15 14 5-5-5-5M20 9H10a6 6 0 0 0 0 12h3",
    eye: "M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12ZM12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6Z",
    eyeOff: "M3 3l18 18M10 5.2A10 10 0 0 1 12 5c6 0 10 7 10 7a18 18 0 0 1-3 3.6M6.5 6.6A17 17 0 0 0 2 12s4 7 10 7c1.7 0 3.2-.5 4.5-1.3",
    lock: "M6 11h12v10H6zM8.5 11V7.5a3.5 3.5 0 0 1 7 0V11",
    unlock: "M6 11h12v10H6zM8.5 11V7.5a3.5 3.5 0 0 1 6.8-1.2",
    more: "M12 5v1M12 11.5v1M12 18v1",
    left: "M4 3v18M8 7h12v3.5H8zM8 14h7v3.5H8z",
    centre: "M12 3v18M6 7h12v3.5H6zM8.5 14h7v3.5h-7z",
    right: "M20 3v18M4 7h12v3.5H4zM9 14h7v3.5H9z",
    top: "M3 4h18M7 8h3.5v12H7zM14 8h3.5v7H14z",
    middle: "M3 12h18M7 6h3.5v12H7zM14 8.5h3.5v7H14z",
    bottom: "M3 20h18M7 4h3.5v12H7zM14 9h3.5v7H14z",
    spreadX: "M4 4v16M20 4v16M10 8h4v8h-4z",
    spreadY: "M4 4h16M4 20h16M8 10h8v4H8z",
    front: "M12 20V8M7 12l5-5 5 5M5 4h14",
    forward: "M12 19V6M7 11l5-5 5 5",
    backward: "M12 5v13M7 13l5 5 5-5",
    back: "M12 4v12M7 12l5 5 5-5M5 20h14",
    group: "M4 4h4M4 4v4M20 4h-4M20 4v4M4 20h4M4 20v-4M20 20h-4M20 20v-4M8 8h5v5H8zM11 11h5v5h-5z",
    ungroup: "M4 4h8v8H4zM12 12h8v8h-8z",
    grip: "M9 6v.01M15 6v.01M9 12v.01M15 12v.01M9 18v.01M15 18v.01",
    chevron: "m9 6 6 6-6 6",
    clock: "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18ZM12 7v5l3 2",
    copy: "M9 9h11v11H9zM5 15H4V4h11v1",
    trash: "M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13",
    play: "M7 5v14l11-7z",
    stop: "M7 7h10v10H7z",
    reset: "M4 5v5h5M4.6 10a8 8 0 1 1-.4 4",
    warning: "M12 4 2.5 20h19zM12 10v4M12 17v.01",
    keyboard: "M3 6h18v12H3zM7 10v.01M11 10v.01M15 10v.01M8 14h8",
  };
  export type IconName = keyof typeof paths;
</script>

<script lang="ts">
  const { name }: { name: IconName } = $props();
</script>

<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d={paths[name]} /></svg>

<style>
  svg {
    flex: none;
    fill: none;
    stroke: currentColor;
    stroke-width: 1.8;
    stroke-linecap: round;
    stroke-linejoin: round;
  }
</style>
