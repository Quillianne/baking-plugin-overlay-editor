import { connect } from "@bakingcore/sdk";
import { PAGE, SCENES, type Picture, type Scene } from "../shared/scene.ts";
import { Library } from "./library.ts";

const baking = await connect();
const library = await Library.open(baking.storage, async (list) => {
  await baking.pages.setVariants(
    PAGE,
    list.map(({ id, name }) => ({ id, title: name })),
  );
  await baking.publish(`${SCENES}/list`, list);
});

baking.handle<{ id: string }>(`${SCENES}/read`, ({ id }) => library.read(id));
baking.handle<{ id: string }>(`${SCENES}/picture`, ({ id }) => library.picture(id));
baking.handle<{ scene: Scene; base?: number }>(`${SCENES}/save`, ({ scene, base }) =>
  library.save(scene, base),
);
baking.handle<{ id: string }>(`${SCENES}/remove`, ({ id }) => library.remove(id));
baking.handle<Picture>(`${SCENES}/addPicture`, (picture) => library.addPicture(picture));

await baking.ready();
