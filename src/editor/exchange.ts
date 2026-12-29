/** Scenes as files, to share them or to move them to another PC. */

import type { Baking } from "@bakingcore/sdk";
import {
  SCENES,
  newId,
  pictureId,
  pictureRef,
  picturesOf,
  type Picture,
  type Scene,
} from "../shared/scene.ts";

const FORMAT = "baking.scene";

interface SceneFile {
  format: typeof FORMAT;
  version: 1;
  scene: Scene;
  pictures: Record<string, Picture>;
}

export async function exportScene(baking: Baking, scene: Scene): Promise<void> {
  const pictures: Record<string, Picture> = {};
  for (const id of picturesOf(scene)) {
    try {
      pictures[id] = await baking.call<Picture>(`${SCENES}/picture`, { id });
    } catch {
      // A lost picture must not prevent saving the rest.
    }
  }
  const file: SceneFile = { format: FORMAT, version: 1, scene, pictures };
  const link = document.createElement("a");
  link.href = URL.createObjectURL(
    new Blob([JSON.stringify(file)], { type: "application/json" }),
  );
  // Characters that Windows refuses in the name of a file.
  link.download = `${scene.name.replace(/[<>:"/\\|?*]/g, "_")}.scene.json`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 60_000);
}

/** Gives a new scene, ready to be saved. Its content is checked when it is. */
export async function readScene(baking: Baking, text: string): Promise<Scene> {
  const file = JSON.parse(text) as Partial<SceneFile>;
  if (file.format !== FORMAT || file.version !== 1 || !file.scene) throw new Error("not a scene");
  const renamed = new Map<string, string>();
  for (const [id, picture] of Object.entries(file.pictures ?? {})) {
    const added = await baking.call<{ id: string }>(`${SCENES}/addPicture`, picture, {
      timeoutMs: 30_000,
    });
    renamed.set(id, added.id);
  }
  const translate = (value: unknown) => {
    const id = pictureId(value);
    return id ? pictureRef(renamed.get(id) ?? id) : value;
  };
  const translateAll = (props: Record<string, unknown>) =>
    Object.fromEntries(Object.entries(props).map(([name, value]) => [name, translate(value)]));
  const { scene } = file;
  return {
    ...scene,
    id: newId(),
    ...(scene.backdrop && { backdrop: translate(scene.backdrop) as string }),
    items: scene.items.map((item) => ({
      ...item,
      props: translateAll(item.props),
      ...(item.variants && {
        variants: Object.fromEntries(
          Object.entries(item.variants).map(([key, saved]) => [
            key,
            { ...saved, props: translateAll(saved.props) },
          ]),
        ),
      }),
    })),
  };
}
