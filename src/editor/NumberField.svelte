<script lang="ts">
  /** A number that can be typed, or changed with the arrows. */
  interface Props {
    value: number;
    label: string;
    /** Shown inside the field, before the number. */
    prefix?: string;
    unit?: string;
    min?: number;
    max?: number;
    step?: number;
    disabled?: boolean;
    onchange: (value: number) => void;
  }
  const {
    value,
    label,
    prefix,
    unit,
    min = -Infinity,
    max = Infinity,
    step = 1,
    disabled = false,
    onchange,
  }: Props = $props();

  let typed = $state<string>();
  const decimals = $derived(Math.max(2, String(step).split(".")[1]?.length ?? 0));
  const shown = $derived(String(Number(value.toFixed(decimals))));

  const limit = (next: number) => Math.min(max, Math.max(min, Number(next.toFixed(decimals))));

  function type(text: string) {
    typed = text;
    const next = Number(text.replace(",", "."));
    // Out of range while typing is normal: the 1 of 12 when the minimum is 5.
    if (text.trim() !== "" && Number.isFinite(next) && next >= min && next <= max) onchange(next);
  }

  function leave() {
    const next = Number((typed ?? "").replace(",", "."));
    if (typed?.trim() && Number.isFinite(next) && limit(next) !== value) onchange(limit(next));
    typed = undefined;
  }

  function press(event: KeyboardEvent) {
    const direction = { ArrowUp: 1, ArrowDown: -1 }[event.key];
    if (event.key === "Enter") (event.target as HTMLElement).blur();
    if (!direction) return;
    event.preventDefault();
    typed = undefined;
    onchange(limit(value + direction * step * (event.shiftKey ? 10 : 1)));
  }
</script>

<label class={[disabled && "disabled"]} title={label}>
  {#if prefix}<span>{prefix}</span>{/if}
  <input
    type="text"
    inputmode="decimal"
    aria-label={label}
    {disabled}
    value={typed ?? shown}
    oninput={(event) => type(event.currentTarget.value)}
    onfocus={(event) => event.currentTarget.select()}
    onblur={leave}
    onkeydown={press}
  />
  {#if unit}<span>{unit}</span>{/if}
</label>

<style>
  label {
    display: flex;
    align-items: center;
    gap: 6px;
    min-width: 0;
    padding: 0 8px;
    border: 1px solid var(--line);
    border-radius: 8px;
    background: var(--ground);
  }
  label:focus-within {
    outline: 2px solid var(--accent);
    outline-offset: 1px;
  }
  .disabled {
    opacity: 0.5;
  }
  span {
    flex: none;
    color: var(--soft);
  }
  label input:not([type="checkbox"]) {
    flex: 1;
    min-height: 30px;
    padding: 0;
    border: 0;
    outline: 0;
    background: none;
    font-variant-numeric: tabular-nums;
  }
</style>
