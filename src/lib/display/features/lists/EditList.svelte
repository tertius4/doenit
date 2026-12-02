<script>
  import Icon from "$display/comps/Icon.svelte";
  import t from "$display/translate";
  import Api from "$logic/api";
  import { getInitials } from "$lib";
  import { context } from "$logic/context.svelte";
  import { createAuthFlow } from "$display/auth.svelte";
  import ButtonsSignIn from "$display/comps/button/ButtonsSignIn.svelte";
  import toast from "$display/toast/toast.svelte";
  import { onMount, untrack } from "svelte";
  import { backHandler, modalStack } from "$logic/navigation";
  import { on } from "svelte/events";
  import Modal from "$display/comps/modal/Modal.svelte";
  import ModalHeader from "$display/comps/modal/ModalHeader.svelte";
  import ListForm from "./ListForm.svelte";
  import ListBadge from "./ListBadge.svelte";
  import ModalSendInvite from "$display/comps/modal/ModalSendInvite.svelte";
  import ButtonLeaveList from "./ButtonLeaveList.svelte";
  import ButtonDeleteList from "./ButtonDeleteList.svelte";
  import ContactPicker from "./ContactPicker.svelte";
  import { goto, invalidate } from "$app/navigation";

  /**
   * @typedef {Object} Props
   * @prop {boolean} [open=false]
   * @prop {string} [id]
   * @prop {string} [owner_id]
   * @prop {string} [name=""]
   * @prop {string} [description=""]
   * @prop {boolean} [is_shared=false] - Whether the list has its own scope yet.
   * @prop {boolean} [completable=false]
   * @prop {string | null} [target_date=null]
   * @prop {string | null} [icon=null]
   * @prop {string | null} [color=null]
   * @prop {number} [task_count=0] - Open tasks in the list.
   * @prop {() => *} [onclose]
   */

  /** @type {Props} */
  let {
    open = $bindable(false),
    id,
    owner_id,
    name = "",
    description = "",
    is_shared = false,
    completable = false,
    target_date = null,
    icon = null,
    color = null,
    task_count = 0,
    onclose,
  } = $props();

  let invite_open = $state(false);
  let is_loading = $state(false);

  /** @type {import("$logic/api/lists").ListMember[]} */
  let members = $state([]);
  /** @type {DB.Contact[]} */
  let all_contacts = $state([]);
  /** @type {Set<string>} ids of contacts/members with a request in flight */
  let pending = $state(new Set());
  /** @type {import("$logic/api/lists").ListMember | null} */
  let member_to_remove = $state(null);
  /** @type {DB.Contact | null} The first person a private list with tasks is shared with waits for a yes. */
  let contact_to_share = $state(null);

  const is_owner = $derived(!!owner_id && owner_id === (context.user?.id ?? "device"));
  const is_signed_in = $derived(!!context.user?.id);
  const auth = createAuthFlow();
  const my_member = $derived(members.find((m) => m.is_me) ?? null);
  const is_admin = $derived(is_owner || my_member?.role === "admin");
  const my_name = $derived(context.user?.name || context.user?.email_address);
  const member_initials = $derived(initialsByMember());
  const open_tasks_label = $derived(openTasksLabel());
  const members_label = $derived(membersLabel());
  const is_private = $derived(members.length < 2);
  const no_members_label = $derived(is_shared ? t("no_members_yet") : t("just_you"));
  const member_uids = $derived(new Set(members.map((m) => m.firebase_uid)));
  const available_contacts = $derived(all_contacts.filter((c) => c.firebase_uid && !member_uids.has(c.firebase_uid)));
  const member_groups = $derived(splitMembers());

  let load_id = 0;

  async function loadMembers() {
    if (!id) return;

    const current = ++load_id;
    is_loading = true;

    try {
      // The owner is known up front, so contacts can load in parallel; other admins are only known after the members.
      const members_promise = Api.lists.getMembers(id);
      const contacts_promise = is_owner ? Api.lists.getContacts() : null;

      const members_result = await members_promise;
      if (current !== load_id) return;
      if (!members_result.ok) return toast.error(members_result.error);
      members = members_result.value;

      const should_load_contacts = is_owner || members.some((m) => m.is_me && m.role === "admin");
      if (!should_load_contacts) return;

      const contacts_result = await (contacts_promise ?? Api.lists.getContacts());
      if (current !== load_id) return;
      if (!contacts_result.ok) return toast.error(contacts_result.error);
      all_contacts = contacts_result.value;
    } finally {
      if (current === load_id) is_loading = false;
    }
  }

  $effect(() => {
    if (!open) return;

    untrack(loadMembers);

    return () => {
      load_id++; // Drop responses that are still in flight.
      members = [];
      all_contacts = [];
      is_loading = false;
    };
  });

  /**
   * Runs a request for `key`, ignoring repeated taps while it is in flight.
   * @param {string} key
   * @param {() => Promise<*>} request
   */
  async function once(key, request) {
    if (pending.has(key)) return;

    pending = new Set(pending).add(key);
    try {
      await request();
    } finally {
      const next = new Set(pending);
      next.delete(key);
      pending = next;
    }
  }

  /**
   * Sharing a private list shows everything in it to the new member, so with tasks in it, ask first.
   * @param {DB.Contact} contact
   */
  function requestAddMember(contact) {
    if (!is_shared && task_count > 0) {
      contact_to_share = contact;
      return;
    }
    return addMember(contact);
  }

  async function confirmShare() {
    const contact = contact_to_share;
    contact_to_share = null;
    if (contact) await addMember(contact);
  }

  /** @param {DB.Contact} contact */
  function addMember(contact) {
    return once(contact.id, async () => {
      if (!id) return;

      const result = await Api.lists.addMember(id, contact.id);
      if (!result.ok) return toast.error(result.error);

      members = [...members.filter((m) => m.id !== result.value.id), result.value];
    });
  }

  function openTasksLabel() {
    if (task_count === 1) {
      return t("one_open_task");
    }

    return t("open_tasks_count", { count: task_count });
  }

  function membersLabel() {
    if (members.length > 1) {
      return t("members_count", { count: members.length });
    }

    return t("just_you");
  }

  function initialsByMember() {
    const initials = new Map();
    for (const member of members) {
      const label = member.is_me ? my_name : memberLabel(member);
      initials.set(member.id, getInitials(label, 1));
    }

    return initials;
  }

  /** @param {import("$logic/api/lists").ListMember} member */
  function memberLabel(member) {
    if (member.is_me) return t("you");

    return member.contact?.name || member.contact?.email_address || t("unknown_member");
  }

  /** Active members first, then the inactive ones: those only see their own tasks of this list on their home page. */
  function splitMembers() {
    /** @type {import("$logic/api/lists").ListMember[]} */
    const active = [];
    /** @type {import("$logic/api/lists").ListMember[]} */
    const inactive = [];
    for (const member of members) {
      if (member.inactive) {
        inactive.push(member);
      } else {
        active.push(member);
      }
    }

    return { active, inactive };
  }

  /** @param {import("$logic/api/lists").ListMember} member */
  function canToggleActive(member) {
    return member.is_me && !is_private;
  }

  /** @param {import("$logic/api/lists").ListMember} member */
  function toggleActiveLabel(member) {
    if (member.inactive) return t("make_active");

    return t("make_inactive");
  }

  /** @param {import("$logic/api/lists").ListMember} member */
  function toggleActive(member) {
    return once(member.id, async () => {
      const result = await Api.lists.setInactive(member.id, !member.inactive);
      if (!result.ok) return toast.error(result.error);

      members = members.map((m) => (m.id === member.id ? { ...m, inactive: !member.inactive } : m));
    });
  }

  /** @param {import("$logic/api/lists").ListMember} member */
  function canRemove(member) {
    // Leaving is done with the leave button; admin rows (the owner) can't be removed.
    return is_admin && !member.is_me && member.role !== "admin";
  }

  async function confirmRemoveMember() {
    const member = member_to_remove;
    if (!member) return;

    await once(member.id, async () => {
      const result = await Api.lists.removeMember(member.id);
      if (!result.ok) return toast.error(result.error);

      members = members.filter((m) => m.id !== member.id);
      member_to_remove = null;
    });
  }

  // The list's fields, edited in place. Only (re)initialised when the page opens: a sync must not wipe what is typed.
  let local_name = $state("");
  let local_description = $state("");
  let local_completable = $state(false);
  /** @type {string | null} */
  let local_target_date = $state(null);
  /** @type {string | null} */
  let local_icon = $state(null);
  /** @type {string | null} */
  let local_color = $state(null);
  let error_message = $state("");
  let name_invalid = $state(false);
  let is_saving = $state(false);

  $effect(() => {
    if (!open) return;

    untrack(() => {
      local_name = name;
      local_description = description;
      local_completable = completable;
      local_target_date = target_date;
      local_icon = icon;
      local_color = color;
      clearError();
    });
  });

  const is_dirty = $derived(
    local_name.trim() !== name ||
      local_description.trim() !== (description ?? "") ||
      local_completable !== completable ||
      local_target_date !== target_date ||
      local_icon !== icon ||
      local_color !== color,
  );

  function clearError() {
    error_message = "";
    name_invalid = false;
  }

  async function save() {
    if (!id || is_saving || !is_dirty) return;
    clearError();

    if (!local_name.trim()) {
      name_invalid = true;
      error_message = t("enter_list_name");
      return;
    }

    is_saving = true;
    try {
      const result = await Api.lists.save({
        id,
        name: local_name,
        description: local_description,
        completable: local_completable,
        target_date: local_completable ? local_target_date : null,
        icon: local_icon,
        color: local_color,
      });
      if (!result.ok) return (error_message = result.error ?? t("something_went_wrong"));

      await invalidate("lists:page");
      handleClose();
    } finally {
      is_saving = false;
    }
  }

  // The list id is what the public API expects as `list_id`.
  async function copyListId() {
    if (!id) return;

    const result = await Api.clipboard.copy(id);
    if (!result.ok) toast.error(t("copy_failed"));
  }

  function handleClose() {
    open = false;
    if (onclose) onclose();
  }

  /** The list is gone for this user, so its page is no longer reachable. */
  function leavePage() {
    open = false;
    goto("/lists", { replaceState: true, invalidateAll: true });
  }

  /** @type {symbol | undefined} */
  let stack_token;

  onMount(() => {
    const token = backHandler.register(() => {
      if (!open || !stack_token || !modalStack.isTop(stack_token)) return false;
      handleClose();
      return true;
    }, 1000);

    return () => backHandler.unregister(token);
  });

  $effect(() => {
    if (!open) return;

    const entry = modalStack.push();
    stack_token = entry;

    return () => {
      modalStack.remove(entry);
      stack_token = undefined;
    };
  });

  function closeOnEsc() {
    return on(window, "keydown", (e) => {
      if (e.key === "Escape" && stack_token && modalStack.isTop(stack_token)) handleClose();
    });
  }

  /** Move focus into the dialog and give it back when it closes. */
  function manageFocus(/** @type {HTMLElement} */ node) {
    const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    node.focus();

    return () => previous?.focus();
  }
</script>

{#if open}
  <div
    aria-modal="true"
    aria-labelledby="edit-list-title"
    {@attach closeOnEsc}
    {@attach manageFocus}
    role="dialog"
    tabindex="-1"
    class="fixed inset-0 z-40 bg-surface outline-none"
    style="top: max(0px, env(safe-area-inset-top)); bottom: calc(env(safe-area-inset-bottom) - 1px); left: max(0px, env(safe-area-inset-left)); right: max(0px, env(safe-area-inset-right));"
  >
    <div class="relative flex flex-col h-full w-full">
      <header class="flex items-center gap-1 px-1 py-1 border-b border-default shrink-0">
        <button
          type="button"
          class="w-11 h-11 flex items-center justify-center rounded-full"
          aria-label={t("back")}
          onclick={handleClose}
        >
          <Icon name="arrow-left" size={22} />
        </button>
        <h1 id="edit-list-title" class="flex-1 text-lg font-bold truncate">{t("list_settings")}</h1>
      </header>

      <!-- Scrollable content -->
      <div class="flex-1 overflow-y-auto p-4 flex flex-col gap-4">
        <div class="flex flex-col items-center gap-2 pt-1 text-center">
          <ListBadge
            icon={is_admin ? local_icon : icon}
            color={is_admin ? local_color : color}
            name={is_admin ? local_name : name}
            size="xl"
          />
          {#if !is_admin}
            <p class="text-2xl font-bold wrap-break-word">{name}</p>
            {#if description}
              <p class="text-muted wrap-break-word">{description}</p>
            {/if}
          {/if}
          <p class="text-sm text-muted">{open_tasks_label} · {members_label}</p>
          {#if is_private && !is_loading}
            <p class="flex items-center gap-1 rounded-full bg-card px-3 py-1 text-sm font-semibold">
              <Icon name="lock" size={14} />{t("list_private")}
            </p>
          {/if}
        </div>

        {#if is_admin}
          <ListForm
            bind:name={local_name}
            bind:description={local_description}
            bind:completable={local_completable}
            bind:target_date={local_target_date}
            bind:icon={local_icon}
            bind:color={local_color}
            error={error_message}
            {name_invalid}
            preview={false}
            group_class="bg-page rounded-2xl p-3.5"
            onedit={clearError}
          />
        {/if}

        <!-- Current members -->
        <section id="list-members" class="bg-page rounded-2xl p-3.5 space-y-4">
        <div>
          <h2 class="text-sm font-semibold text-muted mb-2">{t("list_members")}</h2>

          {#if is_private}
            <ul class="space-y-1">
              {#each members as member (member.id)}
                {@render memberRow(member)}
              {:else}
                <li class="text-sm text-muted">
                  {#if is_loading}
                    <Icon name="loading" size={20} class="animate-spin" />
                  {:else}
                    {no_members_label}
                  {/if}
                </li>
              {/each}
            </ul>
          {:else}
            <h3 class="text-xs font-semibold text-muted mb-1">{t("active_members")}</h3>
            <ul class="space-y-1">
              {#each member_groups.active as member (member.id)}
                {@render memberRow(member)}
              {/each}
            </ul>

            {#if member_groups.inactive.length}
              <h3 class="flex items-center gap-1 text-xs font-semibold text-muted mt-3">
                <Icon name="moon" size={12} />{t("inactive_members")}
              </h3>
              <p class="text-xs text-muted mb-1">{t("inactive_members_hint")}</p>
              <ul class="space-y-1">
                {#each member_groups.inactive as member (member.id)}
                  {@render memberRow(member)}
                {/each}
              </ul>
            {/if}
          {/if}
          {#if is_private && !is_loading}
            <p class="mt-2 flex items-start gap-2 text-sm text-muted">
              <Icon name="lock" size={14} class="mt-0.5 shrink-0" />{t("list_private_hint")}
            </p>
          {/if}
        </div>

        <!-- Add contacts (admin only). Sharing needs an account. -->
        {#if is_admin && !is_signed_in}
          <div class="flex flex-col items-center gap-3">
            <p class="text-sm text-muted text-center">
              {t("sign_in_to_share")}
            </p>
            <ButtonsSignIn {auth} />
          </div>
        {:else if is_admin}
          <div>
            <h2 class="text-sm font-semibold text-muted mb-2">{t("add_member")}</h2>

            {#if !available_contacts.length}
              <p class="text-sm text-muted mb-2">{t("no_contacts_to_add")}</p>
            {:else}
              <ContactPicker contacts={available_contacts} {pending} onpick={requestAddMember} />
            {/if}

            {#if !is_loading}
              <button
                type="button"
                class="w-full flex items-center gap-3 min-h-14 px-3 py-2 rounded-xl border border-dashed border-default text-left"
                onclick={() => (invite_open = true)}
              >
                <span
                  class="shrink-0 h-10 w-10 rounded-full border border-dashed border-primary text-primary flex items-center justify-center"
                >
                  <Icon name="user-plus" size={18} />
                </span>
                <span class="flex flex-col">
                  <span class="font-semibold text-primary">{t("invite_someone_new")}</span>
                  <span class="text-xs text-muted">{t("invite_someone_new_hint")}</span>
                </span>
              </button>
            {/if}
          </div>
        {/if}
        </section>

        <!-- Pushed to the bottom of the screen while the content is short. -->
        <div class="mt-auto flex flex-col items-start gap-1 px-1">
          {#if is_owner && id}
            <ButtonDeleteList list_id={id} {task_count} {is_shared} ondelete={leavePage} />
          {:else if my_member}
            <ButtonLeaveList member_id={my_member.id} onleave={leavePage} />
          {/if}
          {#if id}
            <button type="button" onclick={copyListId} class="min-h-9 text-xs text-muted underline active:opacity-70">
              {t("copy_list_id")}
            </button>
          {/if}
        </div>
      </div>

      {#if is_admin}
        <div class="flex gap-2.5 px-4 py-3 border-t border-default shrink-0">
          <button type="button" class="flex-1 h-12 rounded-xl bg-card font-semibold" onclick={handleClose}>
            {t("cancel")}
          </button>
          <button
            type="button"
            class="flex-2 h-12 rounded-xl bg-primary text-alt font-semibold disabled:opacity-50"
            disabled={!is_dirty || is_saving}
            onclick={save}
          >
            {t("save")}
          </button>
        </div>
      {/if}
    </div>
  </div>

  <ModalSendInvite bind:open={invite_open} />

  <Modal is_open={!!contact_to_share} close_on_outside_click={false} onclose={() => (contact_to_share = null)}>
    <ModalHeader>{t("share_list")}</ModalHeader>
    <p class="text-sm mt-4 mb-6">
      {t("confirm_share_list", {
        count: task_count,
        name: contact_to_share?.name || contact_to_share?.email_address || "",
      })}
    </p>
    <footer class="flex gap-2 justify-between">
      <button type="button" class="text-sm px-4 py-2 rounded-md bg-card" onclick={() => (contact_to_share = null)}>
        {t("cancel")}
      </button>
      <button type="button" class="text-sm px-4 py-2 rounded-md bg-primary text-alt" onclick={confirmShare}>
        {t("share")}
      </button>
    </footer>
  </Modal>

  <Modal is_open={!!member_to_remove} close_on_outside_click={false} onclose={() => (member_to_remove = null)}>
    <ModalHeader>{t("remove_from_list")}</ModalHeader>
    <p class="text-sm mt-4 mb-6">{t("confirm_remove_member")}</p>
    <footer class="flex gap-2 justify-between">
      <button type="button" class="text-sm px-4 py-2 rounded-md bg-card" onclick={() => (member_to_remove = null)}>
        {t("cancel")}
      </button>
      <button type="button" class="text-sm px-4 py-2 rounded-md bg-error text-alt" onclick={confirmRemoveMember}>
        {t("remove_from_list")}
      </button>
    </footer>
  </Modal>
{/if}

{#snippet memberRow(/** @type {import("$logic/api/lists").ListMember} */ member)}
  {@const contact = member.contact}
  <li class="flex items-center gap-3 rounded-xl bg-card px-3 py-2 min-h-14">
    <span class="relative shrink-0">
      {@render avatar(member_initials.get(member.id), 36)}
      <!-- The same moon as on an inactive list's card. -->
      {#if member.inactive}
        <span
          class="absolute -bottom-0.5 -right-0.5 h-4 w-4 rounded-full bg-card text-muted flex items-center justify-center"
        >
          <Icon name="moon" size={11} />
        </span>
      {/if}
    </span>
    <span class="grow min-w-0 flex flex-col">
      <span class="flex items-center gap-1 min-w-0">
        {#if member.role === "admin"}
          <Icon name="crown" size={12} class="shrink-0" />
        {/if}
        <span class="truncate">{memberLabel(member)}</span>
      </span>
      {#if contact?.name && contact.email_address}
        <span class="text-xs text-muted truncate">{contact.email_address}</span>
      {/if}
    </span>

    {#if canToggleActive(member)}
      <button
        type="button"
        class="shrink-0 flex items-center gap-1 h-8 px-3 rounded-full bg-surface text-sm font-semibold disabled:opacity-50"
        disabled={pending.has(member.id)}
        onclick={() => toggleActive(member)}
      >
        {#if !member.inactive}
          <Icon name="moon" size={14} />
        {/if}
        {toggleActiveLabel(member)}
      </button>
    {/if}

    {#if canRemove(member)}
      <button
        type="button"
        title={t("remove_from_list")}
        aria-label={t("remove_from_list")}
        class="text-error shrink-0 disabled:opacity-50"
        disabled={pending.has(member.id)}
        onclick={() => (member_to_remove = member)}
      >
        <Icon name="trash" size={18} />
      </button>
    {/if}
  </li>
{/snippet}

{#snippet avatar(/** @type {string | undefined} */ initials, /** @type {number} */ size)}
  <span
    class="shrink-0 rounded-full bg-surface text-muted font-semibold uppercase flex items-center justify-center"
    style="width: {size}px; height: {size}px;"
    aria-hidden="true"
  >
    {initials}
  </span>
{/snippet}
