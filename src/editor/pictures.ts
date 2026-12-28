import type { Baking } from "@bakingcore/sdk";
import { SCENES, pictureRef, type Picture } from "../shared/scene.ts";
import { t } from "./language.ts";

const LARGEST_MB = 10;
export const PICTURE_TYPES = [
  "image/png",
  "image/jpeg",
  "image/gif",
  "image/webp",
  "image/avif",
  "image/svg+xml",
];

export function toBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).split(",")[1] ?? "");
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}

/** Keeps a file with the scenes, and gives what settings refer to it by. */
export async function addPicture(baking: Baking, file: Blob): Promise<string> {
  if (!PICTURE_TYPES.includes(file.type)) throw new Error(t("pictureUnknown"));
  if (file.size > LARGEST_MB * 1024 * 1024) throw new Error(t("pictureTooBig", { n: LARGEST_MB }));
  const picture: Picture = { type: file.type, data: await toBase64(file) };
  const { id } = await baking.call<{ id: string }>(`${SCENES}/addPicture`, picture, {
    timeoutMs: 30_000,
  });
  return pictureRef(id);
}

const known = new Map<string, Promise<string>>();

/** An address to show a picture kept with the scenes. */
export function pictureUrl(baking: Baking, id: string): Promise<string> {
  let address = known.get(id);
  if (!address) {
    address = baking
      .call<Picture>(`${SCENES}/picture`, { id })
      .then(({ type, data }) => `data:${type};base64,${data}`);
    address.catch(() => known.delete(id));
    known.set(id, address);
  }
  return address;
}
