<script>
  import InputText from "$display/comps/input/InputText.svelte";
  import InputSwitch from "$display/comps/input/InputSwitch.svelte";
  import DatePicker from "$display/features/edit-task/DatePicker.svelte";
  import ListBadge from "./ListBadge.svelte";
  import SelectListStyle from "./SelectListStyle.svelte";
  import { slide } from "svelte/transition";
  import t from "$display/translate";

  /**
   * The fields of a list, for the new-list modal and the list settings page, in three groups: details (name,
   * description), look (icon, colour) and project (has an end, target date). Only a project has a target date.
   *
   * @typedef {Object} Props
   * @prop {string} [name=""]
   * @prop {string} [description=""]
   * @prop {boolean} [completable=false]
   * @prop {string | null} [target_date=null] - YYYY-MM-DD.
   * @prop {string | null} [icon=null] - An id from LIST_ICONS.
   * @prop {string | null} [color=null] - An id from LIST_COLORS.
   * @prop {string} [error] - Message to show under the fields.
   * @prop {boolean} [name_invalid=false] - Highlight the name field.
   * @prop {boolean} [preview=true] - Show the list's badge beside the name (the settings page shows a big one on top).
   * @prop {boolean} [focus_name=false] - Focus the name when the form opens (a new list).
   * @prop {string} [group_class=""] - Classes for each group, e.g. a card on the settings page.
   * @prop {() => *} [onedit] - Called when the user focuses a field again (to clear the error).
   */

  /** @type {Props} */
  let {
    name = $bindable(""),
    description = $bindable(""),
    completable = $bindable(false),
    target_date = $bindable(null),
    icon = $bindable(null),
    color = $bindable(null),
    error = "",
    name_invalid = false,
    preview = true,
    focus_name = false,
    group_class = "",
    onedit,
  } = $props();

  const uid = $props.id();
</script>

<section class={["space-y-3", group_class]}>
  <div class="space-y-1.5">
    <label for="{uid}-name" class="block text-sm font-semibold">{t("list_name_label")}</label>
    <div class="flex items-center gap-3">
      {#if preview}<ListBadge {icon} {color} {name} size="lg" />{/if}
      <div class="flex-1 min-w-0">
        <InputText
          id="{uid}-name"
          value={name}
          onchange={(v) => (name = v)}
          maxlength="100"
          placeholder={t("list_name_placeholder")}
          focus_on_mount={focus_name}
          onfocus={onedit}
          aria-invalid={name_invalid}
        />
      </div>
    </div>
  </div>

  <div class="space-y-1.5">
    <label for="{uid}-description" class="block text-sm font-semibold">
      {t("description")} <span class="font-normal text-muted">({t("optional")})</span>
    </label>
    <textarea
      id="{uid}-description"
      bind:value={description}
      maxlength="250"
      placeholder={t("list_description_placeholder")}
      rows="2"
      onfocus={onedit}
      class="field px-3 py-2.5 w-full resize-none"></textarea>
  </div>
</section>

<section class={["space-y-4", group_class]}>
  <SelectListStyle bind:icon bind:color {name} />
</section>

<section class={["space-y-3", group_class]}>
  <div class="flex items-center gap-3">
    <div class="flex-1 flex flex-col">
      <span class="font-semibold">{t("list_has_end")}</span>
      <span class="text-sm text-muted">{t("list_has_end_hint")}</span>
    </div>
    <InputSwitch
      value={completable}
      aria-label={t("list_has_end")}
      onchange={(value) => {
        completable = value;
        if (!value) target_date = null;
      }}
    />
  </div>

  {#if completable}
    <div class="space-y-1" transition:slide>
      <span class="font-semibold">{t("target_date")}</span>
      <span class="text-sm text-muted">({t("optional")})</span>
      <DatePicker single bind:start={() => target_date ?? "", (value) => (target_date = value || null)} />
    </div>
  {/if}
</section>

{#if error}
  <p class="text-sm text-error" role="alert">{error}</p>
{/if}
