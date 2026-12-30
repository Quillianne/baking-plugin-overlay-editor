<script lang="ts">
  /** An empty scene, or one of the overlays that plugins offer. */
  import type { TemplateLook } from "@bakingcore/overlay-elements";
  import Dialog from "./Dialog.svelte";
  import type { Editor } from "./editor.svelte.ts";
  import { inLanguage, t } from "./language.ts";
  import type { TemplateOffer } from "./templates.ts";

  interface Props {
    editor: Editor;
    onclose: () => void;
    /** Without a template, the scene is empty. */
    onchoose: (template?: TemplateOffer, look?: TemplateLook) => void;
  }
  const { editor, onclose, onchoose }: Props = $props();

  const keyOf = ({ plugin, entry }: TemplateOffer) => `${plugin}/${entry.id}`;
  const alone = $derived(editor.templates.filter(({ entry }) => !entry.looks));
  /** Those that exist in several looks have their own part. */
  const families = $derived(editor.templates.filter(({ entry }) => entry.looks));
</script>

{#snippet card(title: string, about: string, from: string, picture: string | undefined, action: () => void)}
  <button onclick={action}>
    <span class="picture">
      {#if picture}<img src={picture} alt="" loading="lazy" />{/if}
    </span>
    <span class="caption">
      <span class="title">{title}</span>
      {#if about}<span class="soft">{about}</span>{/if}
      {#if from}<span class="soft">{from}</span>{/if}
    </span>
  </button>
{/snippet}

<Dialog title={t("newScene")} wide {onclose}>
  <p class="soft">{t("templatesHelp")}</p>
  <div class="cards">
    {@render card(t("emptyScene"), t("emptySceneHelp"), "", undefined, () => onchoose())}
    {#each alone as template (keyOf(template))}
      {const { title, description, picture } = $derived(template.entry)}
      {@render card(
        inLanguage(title),
        description ? inLanguage(description) : "",
        template.pluginName,
        picture && template.baseUrl + picture,
        () => onchoose(template),
      )}
    {/each}
  </div>
  {#each families as template (keyOf(template))}
    {const { title, description, looks = [] } = $derived(template.entry)}
    <section aria-label={inLanguage(title)}>
      <h3>{inLanguage(title)}</h3>
      {#if description}<p class="soft">{inLanguage(description)}</p>{/if}
      <div class="cards">
        {#each looks as look, index (index)}
          {@render card(
            inLanguage(look.title),
            "",
            "",
            look.picture && template.baseUrl + look.picture,
            () => onchoose(template, look),
          )}
        {/each}
      </div>
      <p class="soft">{template.pluginName}</p>
    </section>
  {/each}
</Dialog>

<style>
  section {
    display: grid;
    gap: 8px;
  }
  h3 {
    font-size: 15px;
    color: var(--text);
  }
  .cards {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(min(240px, 100%), 1fr));
    gap: 12px;
  }
  button {
    flex-direction: column;
    justify-content: flex-start;
    align-items: stretch;
    gap: 0;
    padding: 0;
    overflow: hidden;
    text-align: left;
    white-space: normal;
  }
  .picture {
    aspect-ratio: 16 / 9;
    background: #20242b;
  }
  img {
    display: block;
    width: 100%;
    height: 100%;
    object-fit: cover;
  }
  .caption {
    display: grid;
    gap: 2px;
    padding: 10px 12px;
    line-height: 1.3;
  }
  .title {
    font-weight: 600;
  }
  .soft {
    font-size: 13px;
  }
</style>
