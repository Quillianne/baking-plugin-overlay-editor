<script lang="ts">
  /** The right control for each type of setting. */
  import type { Setting } from "@bakingcore/overlay-elements";
  import { isColor } from "../shared/settings.ts";
  import type { Editor } from "./editor.svelte.ts";
  import Icon from "./Icon.svelte";
  import { inLanguage, t } from "./language.ts";
  import NumberField from "./NumberField.svelte";
  import PictureField from "./PictureField.svelte";

  interface Props {
    editor: Editor;
    name: string;
    setting: Setting;
    value: unknown;
    disabled: boolean;
    onchange: (value: unknown) => void;
  }
  const { editor, name, setting, value, disabled, onchange }: Props = $props();

  const id = $props.id();
  const label = $derived(setting.label ? inLanguage(setting.label) : name);
  const changed = $derived(JSON.stringify(value) !== JSON.stringify(setting.default));

  const opaque = (color: string) => color.slice(0, 7);
  const alpha = (color: string) => (color.length === 9 ? parseInt(color.slice(7), 16) / 255 : 1);
  function withAlpha(color: string, amount: number): string {
    if (amount >= 1) return opaque(color);
    const byte = Math.round(amount * 255);
    return opaque(color) + byte.toString(16).padStart(2, "0");
  }

  /** Chosen options first, in the user's order, then the others. */
  function ordered(options: { value: string }[], chosen: string[]): string[] {
    const rest = options.map((option) => option.value).filter((one) => !chosen.includes(one));
    return [...chosen, ...rest];
  }
  function swap(chosen: string[], index: number, by: number): string[] {
    const next = [...chosen];
    [next[index], next[index + by]] = [next[index + by] as string, next[index] as string];
    return next;
  }

  const FONTS = [
    "system-ui", "Arial", "Arial Black", "Bahnschrift", "Calibri", "Cambria", "Comic Sans MS",
    "Consolas", "Courier New", "Georgia", "Impact", "Segoe UI", "Tahoma", "Times New Roman",
    "Trebuchet MS", "Verdana",
  ];
</script>

<div class={["field", setting.type === "toggle" && "inline"]}>
  <div class="head">
    <label for={id}>{label}</label>
    {#if changed && !disabled}
      <button class="quiet" title={t("reset")} aria-label="{t('reset')}: {label}" onclick={() => onchange(setting.default)}>
        <Icon name="reset" />
      </button>
    {/if}
  </div>

  {#if setting.type === "toggle"}
    <input {id} type="checkbox" {disabled} checked={value as boolean} onchange={(event) => onchange(event.currentTarget.checked)} />
  {:else if setting.type === "number"}
    <NumberField {label} {disabled} value={value as number} min={setting.min} max={setting.max} step={setting.step} unit={setting.unit} {onchange} />
  {:else if setting.type === "text" && setting.multiline}
    <textarea {id} rows="2" {disabled} placeholder={setting.placeholder && inLanguage(setting.placeholder)} value={value as string} oninput={(event) => onchange(event.currentTarget.value)}></textarea>
  {:else if setting.type === "text"}
    <input {id} type="text" {disabled} placeholder={setting.placeholder && inLanguage(setting.placeholder)} value={value as string} oninput={(event) => onchange(event.currentTarget.value)} />
  {:else if setting.type === "font"}
    <input {id} type="text" list="{id}-fonts" title={t("fontHelp")} {disabled} value={value as string} oninput={(event) => onchange(event.currentTarget.value || setting.default)} />
    <datalist id="{id}-fonts">
      {#each FONTS as font (font)}<option value={font}></option>{/each}
    </datalist>
  {:else if setting.type === "color"}
    {const color = $derived(value as string)}
    <div class="row">
      <input {id} type="color" {disabled} value={opaque(color)} oninput={(event) => onchange(withAlpha(event.currentTarget.value, alpha(color)))} />
      <input class="code" type="text" spellcheck="false" aria-label="{label} #" {disabled} value={color} oninput={(event) => isColor(event.currentTarget.value) && onchange(event.currentTarget.value)} />
      <input type="range" min="0" max="1" step="0.01" title={t("transparency")} aria-label="{label}: {t('transparency')}" {disabled} value={alpha(color)} oninput={(event) => onchange(withAlpha(color, event.currentTarget.valueAsNumber))} />
    </div>
  {:else if setting.type === "choice"}
    <select {id} {disabled} value={value as string} onchange={(event) => onchange(event.currentTarget.value)}>
      {#each setting.options as option (option.value)}
        <option value={option.value}>{inLanguage(option.label)}</option>
      {/each}
    </select>
  {:else if setting.type === "choices"}
    {const chosen = $derived(value as string[])}
    <ul {id}>
      {#each ordered(setting.options, chosen) as one, index (one)}
        {const text = $derived(setting.options.find((option) => option.value === one)?.label ?? one)}
        {const on = $derived(chosen.includes(one))}
        <li>
          <label class="row">
            <input type="checkbox" {disabled} checked={on} onchange={() => onchange(on ? chosen.filter((other) => other !== one) : [...chosen, one])} />
            {inLanguage(text)}
          </label>
          {#if on && !disabled}
            <button class="quiet" title={t("moveUp")} aria-label={t("moveUp")} disabled={index === 0} onclick={() => onchange(swap(chosen, index, -1))}><Icon name="forward" /></button>
            <button class="quiet" title={t("moveDown")} aria-label={t("moveDown")} disabled={index === chosen.length - 1} onclick={() => onchange(swap(chosen, index, 1))}><Icon name="backward" /></button>
          {/if}
        </li>
      {/each}
    </ul>
  {:else if setting.type === "image"}
    <PictureField {editor} {label} {disabled} value={value as string} {onchange} />
  {/if}

  {#if setting.help}<p class="soft">{inLanguage(setting.help)}</p>{/if}
</div>

<style>
  .field {
    display: grid;
    gap: 4px;
  }
  .inline {
    grid-template-columns: 1fr auto;
    align-items: center;
  }
  .inline p {
    grid-column: 1 / -1;
  }
  .head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    min-height: 24px;
  }
  .head button {
    min-width: 24px;
    min-height: 24px;
    color: var(--soft);
  }
  input[type="color"] {
    flex: none;
    width: 36px;
    height: 32px;
    padding: 2px;
    border: 1px solid var(--line);
    border-radius: 8px;
    background: var(--ground);
    cursor: pointer;
  }
  .code {
    flex: 1 1 84px;
    font-variant-numeric: tabular-nums;
  }
  input[type="range"] {
    flex: 1 1 50px;
  }
  ul {
    margin: 0;
    padding: 0;
    list-style: none;
  }
  li {
    display: flex;
    align-items: center;
    min-height: 32px;
  }
  li label {
    flex: 1;
  }
  p {
    font-size: 13px;
  }
</style>
