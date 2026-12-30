<script lang="ts">
  /**
   * The scene and what is needed to change it with the mouse. The scene itself is
   * the page that OBS opens, in a frame that never receives the mouse.
   */
  import type { FromFrame, ToFrame } from "../scene/preview.ts";
  import { isNow, pictureId, type Item } from "../shared/scene.ts";
  import type { Editor } from "./editor.svelte.ts";
  import {
    boundsOf,
    centre,
    contains,
    corners,
    follow,
    overlaps,
    resize,
    rotateAround,
    snapMove,
    snapPull,
    tidy,
    type Box,
    type Guide,
    type Handle,
    type Point,
  } from "./geometry.ts";
  import * as items from "./items.ts";
  import { pictureUrl } from "./pictures.ts";
  import { previewAddress, type View } from "./view.svelte.ts";

  interface Props {
    editor: Editor;
    view: View;
    /** Changes when the scene gets a new address. */
    renewed: number;
    /** Shows only the scene, which cannot be zoomed or moved around. */
    fixed?: boolean;
  }
  const { editor, view, renewed, fixed = false }: Props = $props();

  /** Screen pixels before a press becomes a drag, and around lines that attract. */
  const STARTS = 4;
  const REACH = 7;
  const TURN_DISTANCE = 26;
  const STEP = 15;

  let area: HTMLElement;
  let frame = $state<HTMLIFrameElement>();
  let ready = $state(false);
  let guides = $state.raw<Guide[]>([]);
  let marquee = $state.raw<Box>();
  let panning = $state(false);
  let spacePressed = $state(false);
  /** The item under the mouse, which may be empty at this moment. */
  let over = $state.raw<Item>();

  const scene = $derived(editor.scene);
  const sceneId = $derived(editor.scene?.id);

  // The frame

  $effect(() => {
    const listen = ({ source, origin, data }: MessageEvent<FromFrame>) => {
      if (!frame || source !== frame.contentWindow || origin !== location.origin) return;
      // It says hello again when it loads again by itself.
      if (data.type === "hello") {
        ready = false;
        editor.playing = false;
        queueMicrotask(() => (ready = true));
      } else {
        editor.heard(data);
      }
    };
    window.addEventListener("message", listen);
    return () => window.removeEventListener("message", listen);
  });

  export function tell(message: ToFrame): void {
    frame?.contentWindow?.postMessage(message, location.origin);
  }
  $effect(() => {
    if (ready && scene) tell({ type: "show", scene });
  });
  $effect(() => {
    if (ready) tell({ type: "source", ...editor.chosen });
  });
  $effect(() => {
    if (ready) tell({ type: "select", items: [...editor.selection] });
  });

  const address = (id: string, _renewed: number) => previewAddress(editor.baking, id);
  // From `sceneId`, since `scene` changes at each move: asking again would load
  // the frame again.
  const source = $derived(sceneId === undefined ? undefined : address(sceneId, renewed));

  $effect(() => {
    // Fits again when the scene changes size, or when another one is opened.
    if (scene && view.width && view.height && view.fitted) view.fit(scene);
  });
  $effect(() => {
    if (sceneId) view.fitted = true;
  });

  // The mouse

  /** What is for another moment would be in the way, unless it is being changed. */
  const visible = $derived(
    editor.shown.filter(
      (item) => !item.hidden && (isNow(item, editor.now) || editor.selection.has(item.id)),
    ),
  );
  const box = $derived(
    editor.selected.length === 1
      ? (editor.selected[0] as Item)
      : (boundsOf(editor.selected) as Box | undefined),
  );
  const hovered = $derived(
    over && !editor.selection.has(over.id) ? visible.find(({ id }) => id === over?.id) : undefined,
  );
  const turned = $derived(editor.selected.length === 1 ? (editor.selected[0]?.rotation ?? 0) : 0);
  const movable = $derived(editor.editable.size > 0);

  const HANDLES: Handle[] = [
    { x: -1, y: -1 }, { x: 0, y: -1 }, { x: 1, y: -1 }, { x: 1, y: 0 },
    { x: 1, y: 1 }, { x: 0, y: 1 }, { x: -1, y: 1 }, { x: -1, y: 0 },
  ];
  const CURSORS = ["ew-resize", "nwse-resize", "ns-resize", "nesw-resize"];
  function cursor({ x, y }: Handle, rotation: number): string {
    const angle = (Math.atan2(y, x) * 180) / Math.PI + rotation;
    return CURSORS[((Math.round(angle / 45) % 4) + 4) % 4] as string;
  }

  const point = (event: { clientX: number; clientY: number }): Point => {
    const { left, top } = area.getBoundingClientRect();
    return { x: event.clientX - left, y: event.clientY - top };
  };

  function hit(at: Point): Item | undefined {
    const under = visible.filter((item) => !item.locked && contains(item, at));
    // What fills the scene, such as a transition, must not hide the others.
    const fills = ({ width, height }: Item) =>
      scene !== undefined && width >= scene.width && height >= scene.height;
    return under.findLast((item) => !fills(item)) ?? under.at(-1);
  }

  /** Follows the mouse from a press until it is released. */
  function track(
    start: PointerEvent,
    move: (by: Point, event: PointerEvent | KeyboardEvent) => void,
    end: (moved: boolean) => void,
    from = STARTS,
  ): void {
    const target = area;
    target.setPointerCapture(start.pointerId);
    let moved = false;
    let last: Point = { x: 0, y: 0 };
    const keys = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        // It must not also close the page or the selection.
        event.preventDefault();
        editor.cancelDrag();
        stop(true);
      } else if (moved && ["Shift", "Alt"].includes(event.key)) {
        event.preventDefault();
        move(last, event);
      }
    };
    const moving = (event: PointerEvent) => {
      last = { x: event.clientX - start.clientX, y: event.clientY - start.clientY };
      moved ||= Math.hypot(last.x, last.y) >= from;
      if (moved) move(last, event);
    };
    const stop = (cancelled: boolean) => {
      controller.abort();
      guides = [];
      marquee = undefined;
      if (!cancelled) end(moved);
    };
    const controller = new AbortController();
    const { signal } = controller;
    target.addEventListener("pointermove", moving, { signal });
    target.addEventListener("pointerup", () => stop(false), { signal });
    target.addEventListener("lostpointercapture", () => stop(false), { signal });
    window.addEventListener("keydown", keys, { signal, capture: true });
    window.addEventListener("keyup", keys, { signal, capture: true });
  }

  /** What can attract the items being changed. */
  function around(moving: ReadonlySet<string>): Box[] {
    if (!scene) return [];
    const others = visible.filter((item) => !moving.has(item.id));
    return [
      { x: 0, y: 0, width: scene.width, height: scene.height },
      ...others.map((item) => boundsOf([item]) as Box),
    ];
  }

  function press(event: PointerEvent): void {
    if (!scene) return;
    // Leaves the field being typed in.
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
    if (!fixed && (event.button === 1 || (event.button === 0 && spacePressed))) {
      event.preventDefault();
      pan(event);
    } else if (event.button === 0) {
      const at = view.toScene(point(event));
      const item = hit(at);
      if (item) pressItem(event, item);
      else select(event, at);
    }
  }

  function pan(start: PointerEvent): void {
    const { x, y } = view;
    panning = true;
    const move = (by: Point) => view.panBy(x + by.x - view.x, y + by.y - view.y);
    track(start, move, () => (panning = false), 0);
  }

  function pressItem(start: PointerEvent, item: Item): void {
    const alone = start.ctrlKey || start.metaKey;
    const was = editor.selection.has(item.id);
    if (start.shiftKey) {
      editor.toggle(item.id);
      if (!editor.selection.has(item.id)) return;
    } else if (!was || alone) {
      editor.select([item.id], { alone });
    }
    const release = (moved: boolean) => {
      if (moved) editor.drop();
      // A simple click on one of several selected items keeps only this one.
      else if (was && !start.shiftKey) editor.select([item.id], { alone });
    };
    const before = scene?.items ?? [];
    const moving = editor.editable;
    const from = boundsOf(items.pick(before, moving));
    if (!from) return;
    const lines = around(moving);
    const move = (by: Point, { shiftKey, altKey }: PointerEvent | KeyboardEvent) => {
      let x = by.x / view.zoom;
      let y = by.y / view.zoom;
      if (shiftKey) {
        if (Math.abs(x) > Math.abs(y)) y = 0;
        else x = 0;
      }
      x = Math.round(from.x + x) - from.x;
      y = Math.round(from.y + y) - from.y;
      guides = [];
      if (!altKey) {
        const next = { ...from, x: from.x + x, y: from.y + y };
        const snapped = snapMove(next, lines, REACH / view.zoom);
        // The axis that Shift blocks must stay where it is.
        if (!shiftKey || x !== 0) x += snapped.by.x;
        if (!shiftKey || y !== 0) y += snapped.by.y;
        guides = snapped.guides.filter((g) => !shiftKey || (g.axis === "x" ? x !== 0 : y !== 0));
      }
      editor.drag(items.moveBy(before, moving, x, y));
    };
    track(start, move, release);
  }

  function select(start: PointerEvent, at: Point): void {
    const kept = start.shiftKey ? editor.selection : new Set<string>();
    editor.select(kept);
    const move = (by: Point) => {
      const to = { x: at.x + by.x / view.zoom, y: at.y + by.y / view.zoom };
      const zone = {
        x: Math.min(at.x, to.x),
        y: Math.min(at.y, to.y),
        width: Math.abs(to.x - at.x),
        height: Math.abs(to.y - at.y),
      };
      marquee = zone;
      const inside = visible.filter((i) => !i.locked && overlaps(boundsOf([i]) as Box, zone));
      editor.select([...kept, ...inside.map(({ id }) => id)]);
    };
    track(start, move, () => {});
  }

  function pull(start: PointerEvent, handle: Handle): void {
    if (start.button !== 0 || !box) return;
    start.stopPropagation();
    const before = scene?.items ?? [];
    const moving = editor.editable;
    const chosen = items.pick(before, moving);
    const single = chosen.length === 1 ? chosen[0] : undefined;
    const from: Box & { rotation?: number } = single ?? (boundsOf(chosen) as Box);
    const rotation = single?.rotation ?? 0;
    // A turned item cannot be stretched along the sides of the whole selection.
    const together = !single && chosen.some((item) => (item.rotation ?? 0) % 90 !== 0);
    const kept = single ? (editor.offerOf(single)?.entry.keepRatio ?? false) : together;
    const lines = around(moving);
    const move = (by: Point, { shiftKey, altKey }: PointerEvent | KeyboardEvent) => {
      const keepRatio = kept !== shiftKey || together;
      let pulled: Point = { x: by.x / view.zoom, y: by.y / view.zoom };
      guides = [];
      if (rotation === 0 && !keepRatio) {
        // Whole pixels, unless a line attracts it.
        const edge = {
          x: handle.x === 1 ? from.x + from.width : from.x,
          y: handle.y === 1 ? from.y + from.height : from.y,
        };
        pulled = {
          x: Math.round(edge.x + pulled.x) - edge.x,
          y: Math.round(edge.y + pulled.y) - edge.y,
        };
        if (!altKey) ({ pulled, guides } = snapPull(from, handle, pulled, lines, REACH / view.zoom));
      }
      const to = resize(from, handle, pulled, { keepRatio, fromCentre: altKey });
      const place = (item: Item): Item =>
        single
          ? {
              ...item,
              x: tidy(to.x),
              y: tidy(to.y),
              width: tidy(to.width),
              height: tidy(to.height),
            }
          : follow(item, from, to);
      editor.drag(items.edit(before, moving, place));
    };
    track(start, move, () => editor.drop(), 1);
  }

  function spin(start: PointerEvent): void {
    if (start.button !== 0 || !box) return;
    start.stopPropagation();
    const before = scene?.items ?? [];
    const moving = editor.editable;
    const chosen = items.pick(before, moving);
    const pivot = centre(chosen.length === 1 ? (chosen[0] as Item) : (boundsOf(chosen) as Box));
    const first = chosen.length === 1 ? (chosen[0]?.rotation ?? 0) : 0;
    const origin = point(start);
    const angleOf = ({ x, y }: Point) => {
      const middle = view.toScreen(pivot);
      return (Math.atan2(y - middle.y, x - middle.x) * 180) / Math.PI;
    };
    const move = (by: Point, { shiftKey, altKey }: PointerEvent | KeyboardEvent) => {
      const turnedBy = angleOf({ x: origin.x + by.x, y: origin.y + by.y }) - angleOf(origin);
      let angle = first + turnedBy;
      if (shiftKey) angle = Math.round(angle / STEP) * STEP;
      else if (!altKey && Math.abs(angle - Math.round(angle / 90) * 90) < 3) {
        angle = Math.round(angle / 90) * 90;
      } else angle = Math.round(angle);
      editor.drag(items.edit(before, moving, (item) => rotateAround(item, pivot, angle - first)));
    };
    track(start, move, () => editor.drop(), 1);
  }

  function wheel(event: WheelEvent): void {
    event.preventDefault();
    if (fixed) return;
    if (event.ctrlKey || event.metaKey) {
      view.zoomBy(Math.exp(-event.deltaY * (event.deltaMode === 1 ? 0.05 : 0.002)), point(event));
    } else {
      const [x, y] = event.shiftKey && !event.deltaX ? [event.deltaY, 0] : [event.deltaX, event.deltaY];
      view.panBy(-x, -y);
    }
  }
  /** Svelte listens to the wheel passively, and could not stop the page's own zoom. */
  function onwheel(node: HTMLElement) {
    node.addEventListener("wheel", wheel, { passive: false });
    return () => node.removeEventListener("wheel", wheel);
  }

  function space(event: KeyboardEvent): void {
    const { target } = event;
    const typing = target instanceof HTMLElement && target.closest("input, textarea, select, button");
    if (fixed || event.code !== "Space" || typing) return;
    event.preventDefault();
    spacePressed = event.type === "keydown";
  }

  const outline = (item: Item) =>
    corners(item)
      .map((corner) => view.toScreen(corner))
      .map(({ x, y }) => `${x},${y}`)
      .join(" ");

  const backdrop = $derived(scene?.backdrop ?? "dark");
  const backdropPicture = $derived(pictureId(backdrop));

  /** The point of the scene under the mouse, if it is above this area. */
  export function pointAt(event: { clientX: number; clientY: number }): Point | undefined {
    const at = point(event);
    const inside = at.x >= 0 && at.y >= 0 && at.x <= view.width && at.y <= view.height;
    return inside ? view.toScene(at) : undefined;
  }
</script>

<svelte:window onkeydown={space} onkeyup={space} onblur={() => (spacePressed = false)} />

<div
  class={["area", fixed && "fixed"]}
  role="application"
  aria-label={scene?.name}
  bind:this={area}
  bind:clientWidth={view.width}
  bind:clientHeight={view.height}
  {@attach onwheel}
  style:cursor={panning ? "grabbing" : spacePressed ? "grab" : over ? "move" : "default"}
  onpointerdown={press}
  onpointermove={(event) => (over = !event.buttons ? hit(view.toScene(point(event))) : over)}
  onpointerleave={() => (over = undefined)}
>
  {#if scene}
    <div
      class={["scene", !fixed && !backdropPicture && backdrop]}
      style:width="{scene.width}px"
      style:height="{scene.height}px"
      style:transform="translate({view.x}px, {view.y}px) scale({view.zoom})"
      style:--square="{12 / view.zoom}px"
    >
      {#if backdropPicture && !fixed}
        {#await pictureUrl(editor.baking, backdropPicture) then url}
          <img src={url} alt="" />
        {:catch}
          <!-- The picture is gone. -->
        {/await}
      {/if}
      {#key [sceneId, renewed].join()}
        {#await source then src}
          <iframe bind:this={frame} {src} title={scene.name} tabindex="-1"></iframe>
        {:catch}
          <!-- The connection was lost: the page comes back by itself. -->
        {/await}
      {/key}
    </div>

    <svg aria-hidden="true">
      {#if hovered}<polygon points={outline(hovered)} class="over" />{/if}
      {#each editor.selected as item (item.id)}
        <polygon points={outline(item)} class={[!editor.editable.has(item.id) && "locked"]} />
      {/each}
      {#if editor.selected.length > 1 && box}
        {const { x, y } = $derived(view.toScreen(box))}
        <rect class="together" {x} {y} width={box.width * view.zoom} height={box.height * view.zoom} />
      {/if}
      {#each guides as { axis, at, from, to } (axis)}
        {const a = $derived(view.toScreen(axis === "x" ? { x: at, y: from } : { x: from, y: at }))}
        {const b = $derived(view.toScreen(axis === "x" ? { x: at, y: to } : { x: to, y: at }))}
        <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} />
      {/each}
      {#if marquee}
        {const { x, y } = $derived(view.toScreen(marquee))}
        <rect class="marquee" {x} {y} width={marquee.width * view.zoom} height={marquee.height * view.zoom} />
      {/if}
    </svg>

    {#if box && movable && !panning}
      {const middle = $derived(view.toScreen(centre(box)))}
      <div
        class="handles"
        style:width="{box.width * view.zoom}px"
        style:height="{box.height * view.zoom}px"
        style:transform="translate({middle.x}px, {middle.y}px) translate(-50%, -50%) rotate({turned}deg)"
      >
        {#each HANDLES as handle (`${handle.x} ${handle.y}`)}
          {const small = $derived((handle.x === 0 ? box.width : box.height) * view.zoom < 40)}
          {#if (handle.x !== 0 && handle.y !== 0) || !small}
            <div
              class="handle"
              data-handle="{handle.x} {handle.y}"
              role="presentation"
              style:left="{(handle.x + 1) * 50}%"
              style:top="{(handle.y + 1) * 50}%"
              style:cursor={cursor(handle, turned)}
              onpointerdown={(event) => pull(event, handle)}
            ></div>
          {/if}
        {/each}
        <div class="spin" role="presentation" style:top="{-TURN_DISTANCE}px" onpointerdown={spin}></div>
      </div>
    {/if}
  {/if}
</div>

<style>
  .area {
    position: relative;
    height: 100%;
    overflow: hidden;
    touch-action: none;
    user-select: none;
    background: var(--ground);
  }
  .scene {
    position: absolute;
    transform-origin: 0 0;
    background: #20242b;
    box-shadow: 0 0 0 1px var(--line);
  }
  .fixed,
  .fixed .scene {
    background: none;
    box-shadow: none;
  }
  .grid {
    background: repeating-conic-gradient(#9a9a9a 0 25%, #bdbdbd 0 50%) 0 0 / calc(var(--square) * 2)
      calc(var(--square) * 2);
  }
  .light {
    background: #e8ebef;
  }
  .scene img,
  iframe {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    border: 0;
  }
  .scene img {
    object-fit: cover;
  }
  iframe {
    pointer-events: none;
    /* The page has no theme: with another one here, its background would be opaque. */
    color-scheme: light;
  }
  svg {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    pointer-events: none;
    fill: none;
    stroke: var(--select);
    stroke-width: 1.5;
  }
  .locked {
    stroke-dasharray: 5 4;
  }
  .over {
    stroke-width: 1;
    opacity: 0.7;
  }
  .together {
    stroke-dasharray: 3 3;
    stroke-width: 1;
  }
  .marquee {
    fill: color-mix(in srgb, var(--select) 15%, transparent);
    stroke-width: 1;
  }
  line {
    stroke: var(--guide);
    stroke-width: 1;
  }
  .handles {
    position: absolute;
    top: 0;
    left: 0;
    pointer-events: none;
  }
  .handle,
  .spin {
    position: absolute;
    width: 20px;
    height: 20px;
    margin: -10px;
    pointer-events: auto;
  }
  .handle::after,
  .spin::after {
    content: "";
    position: absolute;
    inset: 5px;
    border: 1.5px solid var(--select);
    border-radius: 2px;
    background: #fff;
  }
  .spin {
    left: 50%;
    cursor: grab;
  }
  .spin::after {
    border-radius: 50%;
  }
</style>
