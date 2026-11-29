<script>
  import Icon from "$display/comps/Icon.svelte";
  import t from "$display/translate";
  import { colorVar, LIST_COLORS, LIST_ICONS, listLetter } from "$logic/list-style";

  /**
   * The Icon and Colour fields of the list form: a grid of the fixed icons (the first is "no icon", which shows the
   * first letter of the name) and a row of the eight colours.
   *
   * @typedef {Object} Props
   * @prop {string | null} [icon=null]
   * @prop {string | null} [color=null]
   * @prop {string} [name=""] - For the letter of "no icon".
   */

  /** @type {Props} */
  let { icon = $bindable(null), color = $bindable(null), name = "" } = $props();

  const tint = $derived(colorVar(color));
  const options = [null, ...LIST_ICONS];

  /** @param {string | null} option */
  function optionLabel(option) {
    if (!option) {
      return t("list_no_icon");
    }

    return t(/** @type {import("$display/translate").TranslationKey} */ (`list_icon_${option}`));
  }
</script>

<fieldset>
  <legend class="text-sm font-semibold text-muted mb-2">{t("list_icon")}</legend>
  <!-- As many 44 px columns as fit: about 6 on a small phone, more on a tablet. -->
  <div class="grid grid-cols-[repeat(auto-fill,minmax(2.75rem,1fr))] gap-1.5" style="--list: {tint}">
    {#each options as option (option ?? "none")}
      {@const selected = option === icon}
      {@const option_label = optionLabel(option)}
      <button
        type="button"
        aria-pressed={selected}
        aria-label={option_label}
        title={option_label}
        onclick={() => (icon = option)}
        class={[
          "relative h-11 rounded-xl flex items-center justify-center border-2 transition-colors ",
          selected ? "border-(--list) text-(--list)" : "border-transparent bg-card text-muted",
        ]}
      >
        <!-- The tint as its own layer: older WebViews have no color-mix(). -->
        {#if selected}<span class="absolute inset-0 rounded-[10px] bg-(--list) opacity-20"></span>{/if}
        {#if option}
          <Icon name="list-{option}" size={22} class="relative" />
        {:else}
          <span class="relative font-bold text-lg leading-none">{listLetter(name)}</span>
        {/if}
      </button>
    {/each}
  </div>
</fieldset>

<fieldset>
  <legend class="text-sm font-semibold text-muted mb-2">{t("list_color")}</legend>
  <div class="grid grid-cols-8 gap-1.5">
    {#each LIST_COLORS as option (option)}
      {@const selected = option === color}
      <button
        type="button"
        aria-pressed={selected}
        aria-label={t(`list_color_${option}`)}
        title={t(`list_color_${option}`)}
        onclick={() => (color = option)}
        class={[
          "h-11 rounded-xl flex items-center justify-center bg-card border-2",
          selected ? "border-(--color-text-0)" : "border-transparent",
        ]}
      >
        <span class="w-6 h-6 rounded-full" style="background: {colorVar(option)}"></span>
      </button>
    {/each}
  </div>
</fieldset>
