<script lang="ts">
  /** Above the game when no scene exists yet: the full editor would hide the game. */
  import Bar from "./Bar.svelte";
  import { t } from "./language.ts";

  const close = () => window.close();
</script>

<svelte:window onkeydown={({ key }) => key === "Escape" && close()} />

<Bar>
  <span>{t("inGameNoScene")}</span>
  <button class="main" onclick={close}>{t("close")}</button>
</Bar>
