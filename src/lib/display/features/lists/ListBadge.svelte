<script>
  import Icon from "$display/comps/Icon.svelte";
  import { colorVar, iconSymbol, listLetter } from "$logic/list-style";

  /**
   * A list's circle: its icon in its colour on a tint of that colour, or the first letter of its name when it has
   * no icon. The Inbox has a fixed icon and stays grey. The tint is its own layer at 20% opacity rather than
   * color-mix(), which older Android WebViews don't know (they fell back to a solid circle that hid the letter).
   *
   * @typedef {Object} Props
   * @prop {string | null} [icon] - An id from LIST_ICONS.
   * @prop {string | null} [color] - An id from LIST_COLORS.
   * @prop {string} [name] - For the letter.
   * @prop {"sm" | "md" | "lg" | "xl"} [size="md"] - 28, 40, 48 or 72 px.
   * @prop {boolean} [inbox=false]
   * @prop {string} [class]
   */

  /** @type {Props} */
  const { icon = null, color = null, name = "", size = "md", inbox = false, class: className = "" } = $props();

  const SIZES = {
    sm: { box: 28, icon: 16, text: "text-sm" },
    md: { box: 40, icon: 22, text: "text-lg" },
    lg: { box: 48, icon: 24, text: "text-xl" },
    xl: { box: 72, icon: 34, text: "text-3xl" },
  };
  const dims = $derived(SIZES[size]);
  const symbol = $derived(inbox ? "inbox" : iconSymbol(icon));
</script>

<span
  aria-hidden="true"
  class={["relative shrink-0 rounded-full flex items-center justify-center text-(--list)", className]}
  style="--list: {inbox ? 'var(--color-text-2)' : colorVar(color)}; width: {dims.box}px; height: {dims.box}px"
>
  <span class="absolute inset-0 rounded-full bg-(--list) opacity-20"></span>
  {#if symbol}
    <Icon name={symbol} size={dims.icon} class="relative" />
  {:else}
    <span class={["relative font-bold leading-none", dims.text]}>{listLetter(name)}</span>
  {/if}
</span>
