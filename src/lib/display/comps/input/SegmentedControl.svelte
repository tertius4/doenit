<script lang="ts" generics="T extends string">
  import Icon from "$display/comps/Icon.svelte";

  /** Segmented control to pick one of a few options, with a sliding highlight. */
  interface Props {
    options: { value: T; label: string; icon?: string }[];
    value: T | undefined;
    onchange: (value: T) => void;
    /** Fully rounded ends instead of rounded corners. */
    pill?: boolean;
    /** Highlight the selected option with the primary colour instead of the surface colour. */
    primary?: boolean;
    class?: string;
    [key: string]: any;
  }

  const { options, value, onchange, pill = false, primary = false, ...rest }: Props = $props();

  const index = $derived(
    Math.max(
      0,
      options.findIndex((option) => option.value === value),
    ),
  );

  const rounded = $derived(pill ? "rounded-full" : "rounded-lg");
</script>

<div {...rest} class={["relative flex h-12 w-full p-1 bg-card", rounded, rest.class]} role="radiogroup">
  <div
    class="absolute top-1 bottom-1 left-1 transition-transform {rounded} {primary ? 'bg-primary' : 'bg-surface'}"
    style:width="calc((100% - 0.5rem) / {options.length})"
    style:transform="translateX({index * 100}%)"
  ></div>

  {#each options as option (option.value)}
    <button
      type="button"
      role="radio"
      aria-checked={option.value === value}
      class={[
        "relative flex-1 flex h-full justify-center items-center gap-2 font-medium",
        primary && option.value === value ? "text-alt" : "",
        rounded,
      ]}
      onclick={() => onchange(option.value)}
    >
      {#if option.icon}
        <Icon name={option.icon} />
      {/if}
      {option.label}
    </button>
  {/each}
</div>
