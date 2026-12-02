<script>
  import Icon from "$display/comps/Icon.svelte";
  import t from "$display/translate";
  import { getInitials } from "$lib";

  /**
   * Contacts to add to a list. Adds straight away (EditList), or toggles a selection when `selected` is given
   * (ModalList, where the list does not exist yet).
   *
   * @typedef {Object} Props
   * @prop {DB.Contact[]} contacts
   * @prop {Set<string>} [selected] - Ids of the picked contacts; shows a tick instead of "Add" on them.
   * @prop {Set<string>} [pending] - Ids of contacts with a request in flight.
   * @prop {(contact: DB.Contact) => *} onpick
   */

  /** @type {Props} */
  let { contacts, selected, pending = new Set(), onpick } = $props();

  const SEARCH_THRESHOLD = 6;

  let search = $state("");

  const show_search = $derived(contacts.length >= SEARCH_THRESHOLD);
  const filtered_contacts = $derived(filterContacts());

  function filterContacts() {
    const query = search.trim().toLowerCase();
    if (!query) return contacts;

    return contacts.filter((c) => `${c.name ?? ""} ${c.email_address ?? ""}`.toLowerCase().includes(query));
  }

  /** @param {DB.Contact} contact */
  function contactLabel(contact) {
    return contact.name || contact.email_address || "";
  }
</script>

{#if show_search}
  <input
    type="search"
    bind:value={search}
    placeholder={t("search_contacts")}
    aria-label={t("search_contacts")}
    class="field px-3 h-11 mb-2 w-full"
  />
{/if}

<ul class="space-y-2 mb-2">
  {#each filtered_contacts as contact (contact.id)}
    {@const label = contactLabel(contact)}
    {@const is_selected = !!selected?.has(contact.id)}
    <li>
      <!-- The whole card picks the contact; the pill only shows what a tap does. -->
      <button
        type="button"
        aria-label={t("add_member_named", { name: label })}
        aria-pressed={selected ? is_selected : undefined}
        class={[
          "w-full flex items-center gap-3 min-h-16 px-3 py-2 rounded-xl bg-card border text-left",
          "active:scale-[0.98] disabled:opacity-60",
          is_selected ? "border-primary" : "border-default",
        ]}
        disabled={pending.has(contact.id)}
        onclick={() => onpick(contact)}
      >
        <span
          class="shrink-0 h-10 w-10 rounded-full bg-surface text-muted font-semibold uppercase flex items-center justify-center"
          aria-hidden="true"
        >
          {getInitials(label, 1)}
        </span>
        <span class="grow min-w-0 flex flex-col">
          <span class="font-semibold truncate">{label}</span>
          {#if contact.name && contact.email_address}
            <span class="text-sm text-muted truncate">{contact.email_address}</span>
          {/if}
        </span>
        <span
          class="shrink-0 flex items-center gap-1 h-8 px-3 rounded-full bg-primary text-alt text-sm font-semibold"
        >
          {#if pending.has(contact.id)}
            <Icon name="loading" size={14} class="animate-spin" />
          {:else if is_selected}
            <Icon name="check" size={14} />
          {:else}
            <Icon name="plus" size={14} />
          {/if}
          {#if !is_selected}
            {t("add")}
          {/if}
        </span>
      </button>
    </li>
  {/each}
</ul>
