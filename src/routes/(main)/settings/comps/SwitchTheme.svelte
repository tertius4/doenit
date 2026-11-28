<script>
  /** @typedef {Domain.Settings["theme"]} Theme */

  import SegmentedControl from "$display/comps/input/SegmentedControl.svelte";
  import { context } from "$logic/context.svelte";
  import t from "$display/translate";
  import Api from "$logic/api";

  /** @type {{ value: Theme, label: string, icon: string }[]} */
  const options = $derived([
    { value: "light", label: t("light_theme"), icon: "sun" },
    { value: "dark", label: t("dark_theme"), icon: "moon" },
  ]);

  /** @param {Theme} theme */
  async function handleChange(theme) {
    await Api.settings.update({ theme });
  }
</script>

<SegmentedControl {options} value={context.settings.theme} onchange={handleChange} />
