<script>
  import { subscribeUnreadCount } from "$display/view/notifications";
  import { context } from "$logic/context.svelte";
  import { onDestroy } from "svelte";

  /**
   * @typedef {Object} Props
   */

  /** @type {Props & import("svelte/elements").HTMLAttributes<HTMLSpanElement>} */
  const { ...rest } = $props();

  let count = $state(0);
  let unsubscribe = () => {};
  let subscribed_user_id = "";

  const count_label = $derived(count > 9 ? "9+" : String(count));

  $effect(() => {
    const user_id = context.user?.firebase_uid ?? "";
    if (user_id === subscribed_user_id) return;

    unsubscribe();
    subscribed_user_id = user_id;
    count = 0;

    if (!user_id) return;

    unsubscribe = subscribeUnreadCount(user_id, (unread) => (count = unread));
  });

  onDestroy(() => unsubscribe());
</script>

{#if count}
  <span
    {...rest}
    aria-label={`${count} unread notifications`}
    class={[
      "min-w-5 h-5 px-1 rounded-full bg-error text-white text-xs font-bold flex items-center justify-center leading-none",
      rest.class || "",
    ]}
  >
    {count_label}
  </span>
{/if}
