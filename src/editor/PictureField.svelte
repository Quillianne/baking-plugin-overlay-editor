<script lang="ts">
  import { pictureId } from "../shared/scene.ts";
  import type { Editor } from "./editor.svelte.ts";
  import { t } from "./language.ts";
  import { PICTURE_TYPES, addPicture, pictureUrl } from "./pictures.ts";

  interface Props {
    editor: Editor;
    value: string;
    label: string;
    disabled?: boolean;
    onchange: (value: string) => void;
  }
  const { editor, value, label, disabled = false, onchange }: Props = $props();

  let input: HTMLInputElement;
  let problem = $state("");
  let busy = $state(false);
  const id = $derived(pictureId(value));

  async function choose() {
    const file = input.files?.[0];
    input.value = "";
    if (!file) return;
    busy = true;
    problem = "";
    try {
      onchange(await addPicture(editor.baking, file));
    } catch (error) {
      problem = error instanceof Error ? error.message : String(error);
    }
    busy = false;
  }
</script>

<div class="row">
  {#if id}
    {#await pictureUrl(editor.baking, id) then url}
      <img src={url} alt="" />
    {:catch}
      <!-- The picture is gone: only the buttons are left. -->
    {/await}
  {/if}
  <button disabled={disabled || busy} aria-label="{label}: {t('choosePicture')}" onclick={() => input.click()}>
    {id ? t("changePicture") : t("choosePicture")}
  </button>
  {#if id}
    <button {disabled} onclick={() => onchange("")}>{t("removePicture")}</button>
  {/if}
</div>
{#if problem}<p class="problem" role="alert">{problem}</p>{/if}
<input bind:this={input} type="file" accept={PICTURE_TYPES.join()} hidden onchange={choose} />

<style>
  .row {
    flex-wrap: wrap;
  }
  img {
    width: 48px;
    height: 32px;
    object-fit: contain;
    border-radius: 6px;
    background: #808080;
  }
  .problem {
    margin-top: 4px;
    color: var(--danger);
  }
</style>
