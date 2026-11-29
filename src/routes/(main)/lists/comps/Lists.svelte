<script>
  import Icon from "$display/comps/Icon.svelte";
  import CardList from "$display/features/lists/CardList.svelte";
  import ListBadge from "$display/features/lists/ListBadge.svelte";
  import t from "$display/translate";
  import View from "$display/view";
  import { goto } from "$app/navigation";
  import { INBOX_ID } from "$lib";
  import { onMount } from "svelte";
  import { slide } from "svelte/transition";

  /** @type {AL.ListListItem[]} */
  let lists = $state([]);
  /** @type {AL.ListOption[]} */
  let options = $state([]);

  const inbox_count = $derived(options.find((o) => o.id === INBOX_ID)?.task_count ?? 0);
  const projects = $derived(lists.filter((l) => l.completable && !l.completed_at));
  const plain_lists = $derived(lists.filter((l) => !l.completable));
  const completed = $derived(lists.filter((l) => l.completable && l.completed_at));

  let is_loading = $state(true);
  let show_completed = $state(false);

  onMount(View.lists.getList(lists, () => (is_loading = false)));
  onMount(View.lists.options(options));
</script>

{#if is_loading}
  <div class="fixed inset-0 pointer-events-none flex items-center justify-center">
    <Icon name="loading" class="animate-spin text-2xl" />
  </div>
{:else}
  <div class="flex flex-col space-y-2 pt-2">
    <!-- The Inbox holds tasks without a list. It is always there and can't be shared. -->
    <button
      type="button"
      onclick={() => goto(`/lists/${INBOX_ID}`)}
      class="w-full min-h-15 flex items-center gap-3 bg-surface rounded-2xl py-2.5 pl-2.5 pr-3.5 text-left active:bg-card transition-colors"
    >
      <ListBadge inbox />
      <span class="flex-1 font-semibold text-lg leading-none truncate">{t("inbox")}</span>
      <span class="font-mono font-semibold text-lg">{inbox_count}</span>
    </button>

    {#if projects.length}
      <h2 class="text-sm font-semibold text-muted px-1 pt-2">{t("projects")}</h2>
      <div class="grid grid-cols-2 sm:grid-cols-3 gap-3">
        {#each projects as list (list.id)}
          <CardList {list} />
        {/each}
      </div>
    {/if}

    {#if plain_lists.length && projects.length}
      <h2 class="text-sm font-semibold text-muted px-1 pt-2">{t("lists")}</h2>
    {/if}
    {#if plain_lists.length}
      <div class="grid grid-cols-2 sm:grid-cols-3 gap-3">
        {#each plain_lists as list (list.id)}
          <CardList {list} />
        {/each}
      </div>
    {/if}

    {#if !lists.length}
      <div class="flex flex-col items-center justify-center gap-4 pt-16 text-center">
        <Icon name="categories" size={48} class="text-muted opacity-40" />
        <p class="text-muted">{t("no_lists_yet")}</p>
      </div>
    {/if}

    {#if completed.length}
      <button
        type="button"
        onclick={() => (show_completed = !show_completed)}
        class="flex items-center gap-1 text-sm font-semibold text-muted px-1 py-2"
        aria-expanded={show_completed}
      >
        <Icon
          name="chevron-right"
          size={16}
          class="transition-transform"
          style="transform: {show_completed ? 'rotate(90deg);' : 'none'}"
        />
        <span>{t("completed_projects")} ({completed.length})</span>
      </button>

      {#if show_completed}
        <div class="grid grid-cols-2 sm:grid-cols-3 gap-3" transition:slide>
          {#each completed as list (list.id)}
            <CardList {list} />
          {/each}
        </div>
      {/if}
    {/if}
  </div>
{/if}
