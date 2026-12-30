/**
 * The page opened by OBS. The editor uses it too, in a frame, and then says what
 * to show: this way, what users see while editing is what they get.
 */

import { connect, type Baking } from "@bakingcore/sdk";
import type { ElementEntry } from "@bakingcore/overlay-elements";
import { ELEMENTS, SCENES, type Picture, type Scene, type SceneSummary } from "../shared/scene.ts";
import { covers, NO_SCREEN, type Screen } from "../shared/screen.ts";
import { fit } from "../shared/fit.ts";
import { ExampleGame } from "../stage/example.ts";
import { RealGame, SwitchableGame } from "../stage/game.ts";
import { Stage } from "../stage/stage.ts";
import type { FromFrame, ToFrame } from "./preview.ts";
import "./scene.css";

const options = new URLSearchParams(location.hash.slice(1));
const preview = options.has("preview") && window.parent !== window;

/** Pictures come through the connection, since only the `web` folder is served. */
function pictures(baking: Baking): (id: string) => Promise<string> {
  const known = new Map<string, Promise<string>>();
  return (id) => {
    let address = known.get(id);
    if (!address) {
      address = baking
        .call<Picture>(`${SCENES}/picture`, { id })
        .then(({ type, data }) => fetch(`data:${type};base64,${data}`))
        .then(async (answer) => URL.createObjectURL(await answer.blob()));
      // Another attempt is possible later.
      address.catch(() => known.delete(id));
      known.set(id, address);
    }
    return address;
  };
}

const baking = await connect();
const real = new RealGame(baking);
const game = new SwitchableGame(real);
const tell = (message: FromFrame) => window.parent.postMessage(message, location.origin);

const root = document.getElementById("stage") as HTMLElement;
const stage = new Stage({
  root,
  game,
  language: new URLSearchParams(location.search).get("language") ?? navigator.language,
  preview,
  // With the rights of the plugin that offers the element.
  watch: (plugin, item, listener) => baking.watch(item, listener, { for: plugin }),
  call: (plugin, item, input) => baking.call(item, input, { for: plugin }),
  picture: pictures(baking),
  ...(preview && {
    onNow: (now) => tell({ type: "now", now }),
    onStatus: (item, status) => tell({ type: "status", item, status }),
    onDefinition: (element, { version = 1, props = {} }) =>
      // Only plain data can be sent.
      tell({ type: "definition", element, version, settings: JSON.parse(JSON.stringify(props)) }),
    onMigrated: (item, element, version, props) =>
      tell({ type: "migrated", item, element, version, props }),
  }),
});
baking.extensions<ElementEntry>(ELEMENTS, (entries) => stage.offer(entries));

let screen = NO_SCREEN;
/** What replaces the match in the example, or `undefined` with the real game. */
let held: Screen | undefined;
baking.watch<Screen>(`${SCENES}/screen`, (now) => {
  screen = now;
  if (!held) stage.screen = screen;
});
const hold = (next: Screen | undefined) => {
  held = next;
  stage.screen = next ?? screen;
};

if (preview) followEditor();
else followSaved();

function followEditor(): void {
  const example = new ExampleGame();
  window.addEventListener("message", ({ source, origin, data }: MessageEvent<ToFrame>) => {
    if (source !== window.parent || origin !== location.origin) return;
    switch (data.type) {
      case "show":
        stage.show(data.scene);
        break;
      case "select":
        stage.select(data.items);
        break;
      case "source":
        if (data.source === "game") {
          hold(undefined);
          game.use(real);
          stage.mode = "real";
        } else {
          const cover = covers.find((one) => one === data.source);
          hold({ ...NO_SCREEN, ...(cover && { mode: cover }) });
          example.hold(data.source, data.viewer);
          game.use(example);
          stage.mode = "held";
        }
        break;
      case "goal":
        hold(NO_SCREEN);
        example.playGoal(data.viewer, () => {
          stage.mode = "held";
          tell({ type: "played" });
        });
        game.use(example);
        stage.mode = "running";
        break;
    }
  });
  tell({ type: "hello" });
}

function followSaved(): void {
  // At its own size in OBS, and at the size of the game above it.
  let size: { width: number; height: number } | undefined;
  const place = () => {
    if (!size) return;
    const { zoom, x, y } = fit(size, { width: innerWidth, height: innerHeight });
    root.style.transform = `translate(${x}px, ${y}px) scale(${zoom})`;
  };
  window.addEventListener("resize", place);

  let shown: string | undefined;
  baking.watch<SceneSummary[]>(`${SCENES}/list`, async (list) => {
    const summary = list.find(({ id }) => id === baking.variant);
    const version = summary && `${summary.id} ${summary.revision}`;
    if (version === shown) return;
    shown = version;
    if (!summary) {
      stage.show(undefined);
      return;
    }
    try {
      const { scene } = await baking.call<{ scene: Scene }>(`${SCENES}/read`, { id: summary.id });
      // Several saves in a row: only the last one matters.
      if (version !== shown) return;
      size = scene;
      place();
      stage.show(scene);
    } catch (error) {
      if (version === shown) shown = undefined;
      baking.log.error(`the scene cannot be read: ${String(error)}`);
    }
  });
}
