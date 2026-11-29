<script>
  import Icon from "$display/comps/Icon.svelte";
  import EditList from "./EditList.svelte";
  import ProjectProgress from "./ProjectProgress.svelte";
  import ListBadge from "./ListBadge.svelte";
  import View from "$display/view";
  import Api from "$logic/api";
  import t from "$display/translate";
  import toast from "$display/toast/toast.svelte";
  import { context } from "$logic/context.svelte";
  import { getInitials } from "$lib";
  import { invalidate } from "$app/navigation";
  import { onMount } from "svelte";

  /**
   * @typedef {Object} Props
   * @property {{ id: string, name: string, description?: string, owner_id?: string, scope_id?: string | null }} list
   */

  /** @type {Props} */
  const { list } = $props();

  let is_editing = $state(false);

  /** @type {AL.ListListItem[]} */
  const lists = $state([]);
  const members = $derived(lists[0]?.members ?? []);
  const task_count = $derived(lists[0]?.task_count ?? 0);
  const live = $derived(lists[0]);
  const is_admin = $derived(
    list.owner_id === (context.user?.id ?? "device") || members.some((m) => m.is_me && m.is_admin),
  );
  let is_busy = $state(false);

  const my_name = $derived(context.user?.name || context.user?.email_address);
  const avatars = $derived(members.slice(0, 3).map((m) => getInitials(m.is_me ? my_name : m.name, 1)));
  const toggle_icon = $derived(live?.completed_at ? "restore" : "check");
  const toggle_label = $derived(live?.completed_at ? t("reopen") : t("complete"));

  // svelte-ignore state_referenced_locally
  onMount(View.lists.getOne(list.id, lists));

  async function toggleCompleted() {
    if (is_busy || !live) return;
    is_busy = true;
    const result = live.completed_at ? await Api.lists.reopen(list.id) : await Api.lists.complete(list.id);
    is_busy = false;
    if (!result.ok) return toast.error(result.error);
    invalidate("lists:page");
  }
</script>

<!-- One card for the list's state: the name bar opens the settings; a project adds its progress below. -->
<section class="bg-surface rounded-2xl p-1.5">
  <button
    type="button"
    onclick={() => (is_editing = true)}
    aria-label="{list.name}, {t('list_settings')}"
    class="w-full flex flex-col gap-1 rounded-xl p-2 text-left active:bg-card transition-colors"
  >
    <span class="w-full flex items-center gap-2.5">
      <ListBadge icon={live?.icon} color={live?.color} name={list.name} />
      <span class="flex-1 min-w-0 text-xl font-bold leading-tight truncate">{list.name}</span>
      {#if members.length > 1}
        <span class="flex shrink-0" aria-hidden="true">
          {#each avatars as initial, i (i)}
            <span
              class={[
                "w-6 h-6 rounded-full bg-card border-2 border-(--color-bg-1) text-xs flex items-center justify-center uppercase",
                i > 0 && "-ml-2",
              ]}
            >
              {initial}
            </span>
          {/each}
        </span>
      {/if}
      <Icon name="settings" size={20} class="shrink-0 text-muted" />
    </span>
    {#if list.description}
      <span class="w-full text-sm text-muted truncate">{list.description}</span>
    {/if}
  </button>

  {#if live?.completable}
    <div class="flex items-center gap-3 border-t border-default mx-2 mt-1 pt-2.5 pb-1.5">
      <div class="flex-1 min-w-0">
        <ProjectProgress
          done={live.done_count}
          open={live.task_count}
          target_date={live.target_date}
          completed_at={live.completed_at}
          color={live.color}
        />
      </div>
      {#if is_admin}
        <button
          type="button"
          disabled={is_busy}
          onclick={toggleCompleted}
          class={[
            "shrink-0 h-9 flex items-center gap-1.5 rounded-lg px-3 font-semibold text-sm active:opacity-70",
            live.completed_at ? "bg-card" : "bg-primary text-alt",
          ]}
        >
          <Icon name={toggle_icon} size={16} />
          {toggle_label}
        </button>
      {/if}
    </div>
  {/if}
</section>

<EditList
  bind:open={is_editing}
  id={list.id}
  name={list.name}
  description={list.description}
  owner_id={list.owner_id}
  is_shared={!!list.scope_id}
  completable={live?.completable ?? false}
  target_date={live?.target_date ?? null}
  icon={live?.icon ?? null}
  color={live?.color ?? null}
  {task_count}
/>
