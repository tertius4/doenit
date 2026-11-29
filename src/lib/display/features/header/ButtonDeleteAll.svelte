<script>
  import Modal, { ModalHeader } from "$display/comps/modal";
  import { selected_tasks } from "$display/selected.svelte";
  import toast from "$display/toast/toast.svelte";
  import Icon from "$display/comps/Icon.svelte";
  import { onNavigate } from "$app/navigation";
  import { page } from "$app/state";
  import { fade } from "svelte/transition";
  import t from "$display/translate";
  import Api from "$logic/api";

  let is_deleting = $state(false);

  const confirmation = $derived(confirmationText());

  onNavigate(() => {
    selected_tasks.clear();
  });

  function confirmationText() {
    if (selected_tasks.size > 1) {
      return t("delete_confirmation_multiple");
    }

    return t("delete_confirmation_single");
  }

  async function deleteAll() {
    const result = await Api.task.deleteAll({
      ids: [...selected_tasks.values()],
      reset_repeating: !!page.data.is_completed_page,
    });
    if (!result.ok) toast.error(result.error);

    selected_tasks.clear();
    is_deleting = false;
  }

  /**
   * @param {MouseEvent} event
   */
  function handleClick(event) {
    event.stopPropagation();
    is_deleting = true;
  }
</script>

<div class="flex justify-center items-center aspect-square w-10">
  {#if selected_tasks.size}
    <button
      transition:fade
      aria-label={t("delete_tasks")}
      class="aspect-square bg-error text-alt rounded-md flex justify-center items-center p-1.5"
      onclick={handleClick}
      type="button"
    >
      <Icon name="trash" size={28} class="pointer-events-none" />
    </button>
  {/if}
</div>

<Modal bind:is_open={is_deleting} onclose={() => (is_deleting = false)} class="*:space-y-4" onsubmit={deleteAll}>
  <ModalHeader>{t("delete")}</ModalHeader>
  <p>{confirmation}</p>

  <button class="bg-error flex gap-1 items-center text-alt ml-auto px-4 py-2 rounded-md">
    <Icon name="trash" size={28} />
    <span>{t("delete")}</span>
  </button>
</Modal>
