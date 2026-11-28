<script>
  import ButtonLanguage from "$display/features/settings/ButtonLanguage.svelte";
  import Accordion from "$display/comps/button/Accordion.svelte";
  import ButtonTextSize from "./comps/ButtonTextSize.svelte";
  import SwitchTheme from "./comps/SwitchTheme.svelte";
  import { context } from "$logic/context.svelte";
  import t from "$display/translate";
  import Api from "$logic/api";

  const is_af = $derived(context.settings.language === "af");
  const text_size = $derived(context.settings.text_size);

  /**
   * Update App Settings
   * @param {Object} change
   * @param {"af" | "en"} [change.language]
   * @param {"sm" | "md" | "lg"} [change.text_size]
   */
  async function onchange(change) {
    await Api.settings.update(change);
  }
</script>

<Accordion label={t("appearance")}>
  <!-- Theme selector -->
  <div class="mb-6">
    <h3 class="mb-1">{t("theme")}</h3>
    <SwitchTheme />
  </div>

  <!-- Language selector -->
  <div class="mb-6">
    <h3 class="mb-1">{t("language")}</h3>

    <div class="grid grid-cols-2 gap-2 max-w-80">
      <ButtonLanguage
        selected={is_af}
        flag_src="/flags/af.webp"
        language_name={t("afrikaans")}
        onclick={() => onchange({ language: "af" })}
      />
      <ButtonLanguage
        selected={!is_af}
        flag_src="/flags/en.webp"
        language_name={t("english")}
        onclick={() => onchange({ language: "en" })}
      />
    </div>
  </div>

  <!-- Text size selector -->
  <div>
    <h3 class="mb-1">{t("text_size")}</h3>
    <div class="grid grid-cols-3 gap-2 max-w-80">
      <ButtonTextSize class="text-[16px]" onclick={() => onchange({ text_size: "sm" })} selected={text_size === "sm"}>
        {t("small")}
      </ButtonTextSize>
      <ButtonTextSize
        class="text-[20px]"
        onclick={() => onchange({ text_size: "md" })}
        selected={text_size === "md" || text_size == null}
      >
        {t("medium")}
      </ButtonTextSize>
      <ButtonTextSize class="text-[24px]" onclick={() => onchange({ text_size: "lg" })} selected={text_size === "lg"}>
        {t("large")}
      </ButtonTextSize>
    </div>
  </div>
</Accordion>
