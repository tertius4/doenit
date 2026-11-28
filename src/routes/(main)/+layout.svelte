<script>
  import Footer from "$display/features/footer/Footer.svelte";
  import Heading from "$display/features/header/Heading.svelte";
  import { context } from "$logic/context.svelte";
  import { installHardwareBack, navHistory } from "$logic/navigation";
  import { afterNavigate, goto } from "$app/navigation";
  import { Capacitor } from "@capacitor/core";
  import { setContext, onMount, mount, untrack } from "svelte";
  import "../../app.css";
  import syncEngine from "$domain/sync/SyncEngine";
  import DB from "$domain/db";
  import t from "$display/translate";
  import Icon from "$display/comps/Icon.svelte";
  import { runMigration } from "$logic/migrations/1_2/migration";
  import { fade } from "svelte/transition";
  import toast from "$display/toast/toast.svelte";
  import { InAppReview } from "@capacitor-community/in-app-review";
  import { Widget } from "$services/widget";
  import { Theme } from "$services/theme";
  import Api from "$logic/api";
  import DrawerLanguage from "$display/features/settings/DrawerLanguage.svelte";
  import WebGate from "$display/features/web/WebGate.svelte";
  import Sidebar from "$display/features/footer/Sidebar.svelte";
  import UpdateBanner from "$display/features/update/UpdateBanner.svelte";
  import { is_web, registerServiceWorker } from "$services/platform";
  import versionGate from "$services/version-gate.svelte";
  import { captureInviteLinks, pendingInvite } from "$logic/invites/invite-code.svelte";
  import ModalConnectByCode from "$display/comps/modal/ModalConnectByCode.svelte";

  const { children, data } = $props();

  let show_migration_notice = $state(false);
  let is_ready = $state(false);
  /** On the web the app only opens signed in with Sync on (see WebGate). */
  const is_gated = $derived(is_web && is_ready && (!context.user || !Api.personal_sync.isEnabled()));

  const search_text = $state({ value: "" });
  setContext("search_text", search_text);

  onMount(async () => {
    const is_init_done = await data.ready;
    if (!is_init_done) return;

    Widget.init();
    if (Capacitor.isNativePlatform() && !(context.app_state.open_count % 20)) {
      await InAppReview.requestReview();
    }

    if (!context.settings.language) mount(DrawerLanguage, { target: document.body });

    is_ready = true;
  });

  onMount(() => {
    const stop = data.ready.then((is_init_done) =>
      is_init_done ? Api.widget.watchPendingCompletions() : () => {},
    );
    return () => {
      stop.then((fn) => fn());
    };
  });

  onMount(() => installHardwareBack(() => t("press_again_to_exit")));
  onMount(registerServiceWorker);
  // Invite links and QR codes (?nooi=CODE) open ModalConnectByCode below once the user is signed in.
  onMount(captureInviteLinks);

  afterNavigate((navigation) => navHistory.record(navigation));

  // The initial sync is flushed by initApp; only react to later changes here.
  onMount(() => {
    const onOnline = () => syncEngine.requestTick();
    window.addEventListener("online", onOnline);
    return () => window.removeEventListener("online", onOnline);
  });

  $effect(() => {
    if (!is_ready) return;

    untrack(async () => {
      try {
        if (context.app_state.migration_1_complete) return;

        show_migration_notice = true;
        await runMigration();

        const update_result = await DB.app_state.update({ migration_1_complete: true });
        if (!update_result.ok) throw new Error(update_result.error);

        show_migration_notice = false;
      } catch (error) {
        const message = error instanceof Error ? error.message : JSON.stringify(error);
        toast.error("Migration failed: " + message);
        show_migration_notice = false;
      }
    });
  });

  // (Re)attach realtime listeners whenever the active scopes change (membership sync, join/leave, sign-in).
  let realtime_started = false;
  $effect(() => {
    if (!is_ready) return;

    const scopes = [...(context.user_state.active_scopes ?? [])];
    const stop = syncEngine.startRealtimeSync(scopes);
    if (realtime_started) syncEngine.requestTick();
    realtime_started = true;
    return stop;
  });

  $effect(() => {
    // Until settings load, keep the theme the inline script in app.html applied from the cache.
    const theme = context._settings?.theme;
    if (theme) Theme.apply(theme);
  });

  $effect(() => {
    document.documentElement.style.setProperty("--base-size", `var(--${context._settings?.text_size || "md"})`);
  });

  /** Web only: "n" opens the create-task page unless the user is typing. @param {KeyboardEvent} e */
  function onkeydown(e) {
    if (!is_web || e.key !== "n" || e.ctrlKey || e.metaKey || e.altKey) return;
    if ((e.target instanceof Element) && e.target.closest("input, textarea, select, [contenteditable]")) return;
    e.preventDefault();
    goto("/create");
  }
</script>

<svelte:window {onkeydown} />

{#if is_gated}
  <WebGate />
{:else}
  <main
    class="relative flex flex-col text-md text-normal bg-page select-none **:transition-all **:duration-300"
    style="min-height: 100vh; min-height: 100dvh;"
  >
    <Heading />

    <!-- Web desktop: a sidebar replaces the footer's hotbar and bottom nav (see Footer). -->
    <div class="flex grow min-w-0">
      {#if is_web}
        {#await data.ready then ok}
          {#if ok}<Sidebar />{/if}
        {/await}
      {/if}

      <div class="relative max-w-250 overflow-x-hidden w-full min-w-0 md:mx-auto grow bg-page p-2">
        {#if versionGate.outdated}
          <UpdateBanner />
        {/if}

        {#await data.ready}
          <div class="fixed inset-0 pointer-events-none flex items-center justify-center">
            <Icon name="loading" class="animate-spin text-2xl" />
          </div>
        {:then ok}
          {#if ok}
            {@render children()}
          {/if}
        {/await}
      </div>
    </div>

    <Footer />
  </main>
{/if}

{#if is_ready && context.user && pendingInvite.code}
  {#key pendingInvite.code}
    <ModalConnectByCode code={pendingInvite.code} onclose={() => (pendingInvite.code = null)} />
  {/key}
{/if}

{#if show_migration_notice}
  <div transition:fade class="fixed inset-0 bg-black/50 z-50 flex flex-col items-center justify-center p-4 select-none">
    <Icon name="loading" class="text-white animate-spin" />
    <h2 class="text-xl font-bold text-white">{t("migration_notice_title")}</h2>
    <p class="text-white">{t("migration_notice_message")}</p>
  </div>
{/if}
