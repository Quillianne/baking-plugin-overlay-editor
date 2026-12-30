import { connect } from "@bakingcore/sdk";
import { PAGE, SCENES, type Picture, type Scene } from "../shared/scene.ts";
import type { Screen } from "../shared/screen.ts";
import { Library } from "./library.ts";
import { Screens, type Key } from "./screens.ts";

const baking = await connect();
const library = await Library.open(baking.storage, async (list) => {
  // The published SDK has no `remove` yet. An app that does not know it ignores it.
  await baking.request("pages.setVariants", {
    page: PAGE,
    variants: list.map(({ id, name }) => ({ id, title: name })),
    // For the user to delete an overlay from the app.
    remove: `${SCENES}/remove`,
  });
  await baking.publish(`${SCENES}/list`, list);
});

baking.handle<{ id: string }>(`${SCENES}/read`, ({ id }) => library.read(id));
baking.handle<{ id: string }>(`${SCENES}/picture`, ({ id }) => library.picture(id));
baking.handle<{ scene: Scene; base?: number }>(`${SCENES}/save`, ({ scene, base }) =>
  library.save(scene, base),
);
baking.handle<{ id: string }>(`${SCENES}/remove`, ({ id }) => library.remove(id));
baking.handle<Picture>(`${SCENES}/addPicture`, (picture) => library.addPicture(picture));

const screens = new Screens({
  screen: (screen) => baking.publish(`${SCENES}/screen`, screen),
  keys: (keys) => baking.publish(`${SCENES}/keys`, keys),
});
await screens.start();
baking.handle<{ screen: Screen["mode"] }>(`${SCENES}/chooseScreen`, ({ screen }) => screens.choose(screen));
baking.handle<{ screen: Screen["asked"] }>(`${SCENES}/showScreen`, ({ screen }) => screens.ask(screen));
baking.handle<{ until: number | null }>(`${SCENES}/setCountdown`, ({ until }) => screens.count(until));
baking.handle<{ key: Key }>(`${SCENES}/pressKey`, ({ key }) => screens.press(key));

await baking.ready();
