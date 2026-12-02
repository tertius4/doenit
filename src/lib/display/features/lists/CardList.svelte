<script>
  import Icon from "$display/comps/Icon.svelte";
  import { goto } from "$app/navigation";
  import t from "$display/translate";
  import ListBadge from "./ListBadge.svelte";
  import ProjectProgress from "./ProjectProgress.svelte";

  /**
   * A list on the lists page, as a card in a two-column grid: its badge and open tasks (or a project's progress) on
   * top, the name below, and the members or the progress bar at the bottom. A completed project is dimmed.
   *
   * @typedef {Object} Props
   * @property {AL.ListListItem} list
   */

  /** @type {Props} */
  const { list } = $props();

  const total = $derived(list.done_count + list.task_count);
  const members = $derived(list.members.map((member) => member.name).join(", "));
</script>

<button
  type="button"
  onclick={() => goto(`/lists/${list.id}`)}
  class={[
    "w-full min-h-34 flex flex-col gap-2.5 bg-surface rounded-2xl p-3 text-left active:bg-card transition-colors",
    list.completed_at && "opacity-60",
  ]}
>
  <span class="w-full flex items-start gap-2">
    <span class="relative shrink-0">
      <ListBadge icon={list.icon} color={list.color} name={list.name} />
      <!-- Inactive: only my own tasks of this list show on my home page. A moon on the badge, like a status dot. -->
      {#if list.is_inactive}
        <span
          class="absolute -bottom-0.5 -right-0.5 h-4.5 w-4.5 rounded-full bg-surface text-muted flex items-center justify-center"
          title={t("inactive_members")}
        >
          <Icon name="moon" size={12} />
          <span class="sr-only">{t("inactive_members")}</span>
        </span>
      {/if}
    </span>
    {#if list.completable}
      <span class="ml-auto font-mono font-semibold text-sm text-muted pt-0.5">{list.done_count}/{total}</span>
    {:else}
      <span class="ml-auto font-mono font-semibold text-xl leading-none" aria-label="{list.task_count} {t('tasks')}">
        {list.task_count}
      </span>
    {/if}
  </span>

  <span class="w-full font-semibold text-md leading-tight line-clamp-2 wrap-break-word">{list.name}</span>

  <span class="w-full mt-auto flex flex-col gap-1.5 min-w-0">
    {#if list.completable}
      <ProjectProgress
        done={list.done_count}
        open={list.task_count}
        target_date={list.target_date}
        completed_at={list.completed_at}
        color={list.color}
        show_count={false}
      />
    {/if}
    <!-- Only a shared list shows who is in it; a private list has no mark. -->
    {#if list.is_shared}
      <span class="flex items-center gap-1.5 text-sm text-muted min-w-0" title={members}>
        <Icon name="users" size={14} class="shrink-0" />
        <span class="truncate">{members}</span>
      </span>
    {/if}
  </span>
</button>
