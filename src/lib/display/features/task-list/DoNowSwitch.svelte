<script lang="ts">
  import SegmentedControl from "$display/comps/input/SegmentedControl.svelte";
  import { context } from "$logic/context.svelte";
  import toast from "$display/toast/toast.svelte";
  import t from "$display/translate";
  import Api from "$logic/api";

  interface Props {
    count: number;
  }

  const { count }: Props = $props();

  const options = $derived<{ value: HomeMode; label: string }[]>([
    { value: "now", label: t("do_now_count", { count }) },
    { value: "all", label: t("all") },
  ]);

  async function handleChange(mode: HomeMode) {
    const result = await Api.settings.setHomeMode(mode);
    if (!result.ok) toast.error(result.error);
  }
</script>

<SegmentedControl pill primary {options} value={context.home_mode} onchange={handleChange} />
