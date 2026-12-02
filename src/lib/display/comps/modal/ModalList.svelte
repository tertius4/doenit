<script>
  import ModalHeader from "./ModalHeader.svelte";
  import Icon from "$display/comps/Icon.svelte";
  import ListForm from "$display/features/lists/ListForm.svelte";
  import t from "$display/translate";
  import Modal from "./Modal.svelte";
  import Api from "$logic/api";
  import ContactPicker from "$display/features/lists/ContactPicker.svelte";
  import toast from "$display/toast/toast.svelte";

  /**
   * Creates a new list. Contacts picked here are added as members right away, which shares the list; more sharing
   * and editing happens on its settings page (EditList).
   *
   * @typedef {Object} Props
   * @prop {boolean} [open=false] - Whether the modal is open.
   * @prop {(id: string) => *} [onsubmit] - Callback when a list is created.
   * @prop {() => *} [onclose] - Callback when the modal is closed.
   */

  /** @type {Props} */
  let { open = $bindable(false), onsubmit, onclose } = $props();

  let name = $state("");
  let description = $state("");
  let completable = $state(false);
  /** @type {string | null} */
  let target_date = $state(null);
  /** @type {string | null} */
  let icon = $state(null);
  /** @type {string | null} */
  let color = $state(null);
  let error_message = $state("");
  let name_invalid = $state(false);
  let is_loading = $state(false);
  /** @type {DB.Contact[]} Only linked contacts: they can be members. */
  let contacts = $state([]);
  /** @type {Set<string>} Ids of the contacts to add as members once the list exists. */
  let selected = $state(new Set());

  $effect(() => {
    if (open) loadContacts();
  });

  async function loadContacts() {
    const result = await Api.lists.getContacts();
    if (result.ok) contacts = result.value;
  }

  /** @param {DB.Contact} contact */
  function toggleContact(contact) {
    const next = new Set(selected);
    if (next.has(contact.id)) {
      next.delete(contact.id);
    } else {
      next.add(contact.id);
    }
    selected = next;
  }

  /**
   * Adds the picked contacts to the new list. A failure is only reported: the list itself exists.
   * @param {string} list_id
   */
  async function addMembers(list_id) {
    for (const contact_id of selected) {
      const result = await Api.lists.addMember(list_id, contact_id);
      if (!result.ok) toast.error(result.error);
    }
  }

  function reset() {
    name = "";
    description = "";
    completable = false;
    target_date = null;
    icon = null;
    color = null;
    error_message = "";
    name_invalid = false;
    selected = new Set();
  }

  function clearError() {
    error_message = "";
    name_invalid = false;
  }

  async function saveList() {
    if (is_loading) return;

    clearError();

    if (!name.trim()) {
      name_invalid = true;
      error_message = t("enter_list_name");
      return;
    }

    is_loading = true;

    try {
      const result = await Api.lists.save({ name, description, completable, target_date, icon, color });
      if (!result.ok) return (error_message = result.error);

      await addMembers(result.value.id);
      reset();
      open = false;
      if (onsubmit) await onsubmit(result.value.id);
    } finally {
      is_loading = false;
    }
  }

  function handleClose() {
    reset();
    if (onclose) onclose();
  }
</script>

<Modal bind:is_open={open} onclose={handleClose} onsubmit={saveList} class="*:space-y-4">
  <ModalHeader>{t("new_list")}</ModalHeader>

  <ListForm
    bind:name
    bind:description
    bind:completable
    bind:target_date
    bind:icon
    bind:color
    focus_name
    error={error_message}
    {name_invalid}
    onedit={clearError}
  />

  {#if contacts.length}
    <section>
      <h2 class="text-sm font-semibold text-muted mb-2">{t("list_members")}</h2>
      <ContactPicker {contacts} {selected} onpick={toggleContact} />
    </section>
  {/if}

  <button
    class="bg-primary flex gap-1 items-center text-alt px-4 py-2 rounded-md ml-auto disabled:opacity-50"
    type="submit"
    disabled={is_loading}
  >
    <Icon name="plus" size={20} />
    <span>{t("create")}</span>
  </button>
</Modal>
