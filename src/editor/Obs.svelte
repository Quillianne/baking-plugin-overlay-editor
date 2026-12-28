<script lang="ts">
  /** How to show the scene in OBS. */
  import { PAGE, type Scene } from "../shared/scene.ts";
  import type { Editor } from "./editor.svelte.ts";
  import Dialog from "./Dialog.svelte";
  import Icon from "./Icon.svelte";
  import { t } from "./language.ts";

  interface Props {
    editor: Editor;
    scene: Scene;
    onclose: () => void;
    onrenew: () => void;
  }
  const { editor, scene, onclose, onrenew }: Props = $props();

  let address = $state("");
  let copied = $state(false);
  let field: HTMLInputElement;

  $effect(() => {
    void editor.baking.pages.address(PAGE, scene.id).then((url) => (address = url));
  });

  async function copy() {
    try {
      await navigator.clipboard.writeText(address);
    } catch {
      // Where the clipboard is closed to pages, the old way still works.
      field.select();
      document.execCommand("copy");
    }
    copied = true;
    setTimeout(() => (copied = false), 2000);
  }

  async function renew() {
    address = await editor.baking.pages.renewAddress(PAGE, scene.id);
    onrenew();
  }
</script>

<Dialog title={t("addToObs")} {onclose}>
  <p>{t("obsHelp")}</p>
  <div class="row">
    <input bind:this={field} type="text" readonly aria-label={t("address")} value={address} onfocus={() => field.select()} />
    <button class="main" onclick={copy}><Icon name="copy" />{copied ? t("copied") : t("copy")}</button>
  </div>
  <p>
    {t("width")} <strong>{scene.width}</strong>, {t("height").toLowerCase()}
    <strong>{scene.height}</strong>
  </p>
  <p class="soft">{t("obsSecret")}</p>
  <div class="row end">
    <button onclick={renew}>{t("renew")}</button>
    <button onclick={onclose}>{t("close")}</button>
  </div>
</Dialog>

<style>
  .end {
    flex-wrap: wrap;
    justify-content: flex-end;
  }
</style>
