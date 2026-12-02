import { App } from "@capacitor/app";
import Photos from "$services/photos.svelte";
import { runListMigration } from "$logic/migrations/2_3/migration";
import { Device } from "@capacitor/device";
import DB from "$lib/domain/db";
import scopeManager from "$lib/domain/sync/ScopeManager";
import { MembershipService } from "$lib/domain/sync/MembershipService";
import { ContactNames } from "$lib/domain/sync/ContactNames";
import { claimPersonalData } from "$lib/domain/sync/ownership";
import { Subscription, distinctUntilChanged, map } from "rxjs";
import Api from "$logic/api";
import { applyLanguage } from "$display/language.svelte";
import syncEngine from "$domain/sync/SyncEngine";
import syncStatus from "$domain/sync/sync-status.svelte";
import firestore from "$services/firestore";
import { wait } from "$lib";

/** How long sign-in / sign-out waits for the network before letting the UI continue. */
const REMOTE_SYNC_TIMEOUT_MS = 10_000;

class ContextClass {
  private _user: DB.User | null = $state(null);
  _settings: DB.Settings | null = $state(null);
  private _app_state: DB.AppState | null = $state(null);
  private _user_state: DB.UserState | null = $state(null);

  get user() {
    return this._user;
  }

  set user(value: DB.User | null) {
    this._user = value;
  }

  get settings(): DB.Settings {
    if (!this._settings) throw Error("Settings not loaded");
    return this._settings;
  }

  set settings(value: DB.Settings | null) {
    this._settings = value;
  }

  /** Which tasks the home list shows. Lives on the user's state when signed in, else on the device's. */
  get home_mode(): HomeMode {
    const state = this._user ? this._user_state : this._app_state;
    return state?.home_mode ?? "now";
  }

  /** The signed-in user's synced scopes; empty while signed out or before the user state has loaded. */
  get active_scopes(): string[] {
    return this._user_state?.active_scopes ?? [];
  }

  get app_state(): DB.AppState {
    if (!this._app_state) throw Error("App state not loaded");
    return this._app_state;
  }

  set app_state(value: DB.AppState | null) {
    this._app_state = value;
  }

  get user_state(): DB.UserState {
    if (!this._user_state) throw Error("User state not loaded");
    return this._user_state;
  }

  set user_state(value: DB.UserState | null) {
    this._user_state = value;
  }
}

export const context = $state(new ContextClass());

let _user_subscriptions: Subscription | null = null;
let _scope_unsubscribe: (() => void) | null = null;
let _invite_unsubscribe: (() => void) | null = null;
let _notification_unsubscribe: (() => void) | null = null;
let _inbox_unsubscribe: (() => void) | null = null;
let _photos_queued = false;
let _scope_generation = 0;
let _app_subscriptions = new Subscription();

function subscribeForUser(user_id: string | null) {
  _user_subscriptions?.unsubscribe();
  _user_subscriptions = new Subscription();

  _scope_generation++;
  _scope_unsubscribe?.();
  _scope_unsubscribe = null;
  _invite_unsubscribe?.();
  _invite_unsubscribe = null;
  _notification_unsubscribe?.();
  _notification_unsubscribe = null;
  _inbox_unsubscribe?.();
  _inbox_unsubscribe = null;
  ContactNames.watch(null, false);

  if (user_id) {
    const generation = _scope_generation;
    scopeManager
      .watchUserScopes(async (scopes) => {
        const previous = await scopeManager.getUserScopes();
        await DB.user_state.upsert({ id: user_id, user_id, active_scopes: scopes });
        const firebase_uid = context.user?.firebase_uid;
        if (firebase_uid) {
          await MembershipService.applyPersonalSync(firebase_uid, previous, scopes).catch((err) =>
            console.warn("[context] applying personal sync failed:", err),
          );
        }

        // Once per start: photos of syncing tasks that never reached the cloud (e.g. taken before photo sync).
        if (!_photos_queued) {
          _photos_queued = true;
          Photos.queueAllUploads(scopes).catch((err) => console.warn("[context] queueing photo uploads failed:", err));
        }

        // Scopes the user was removed from (left, removed or disbanded): drop their local data.
        for (const scope_id of previous.filter((id) => !scopes.includes(id))) {
          await scopeManager
            .purgeLocalScope(scope_id)
            .catch((err) => console.warn(`[context] purging scope ${scope_id} failed:`, err));
        }
      })
      .then((unsub) => {
        // A newer subscribeForUser call already replaced this one, so drop the stale listener.
        if (generation !== _scope_generation) return unsub();
        _scope_unsubscribe = unsub;
      })
      .catch((err) => console.warn("[context] watchUserScopes failed:", err));

    // New invites and accepted/rejected replies show up without restarting the app.
    scopeManager
      .watchUserInvites(() => {
        Api.invites.pull().catch((err) => console.warn("[context] invite pull failed:", err));
      })
      .then((unsub) => {
        if (generation !== _scope_generation) return unsub();
        _invite_unsubscribe = unsub;
      })
      .catch((err) => console.warn("[context] watchUserInvites failed:", err));

    // New notifications show up in the inbox (and badge) without restarting the app.
    scopeManager
      .watchUserNotifications(() => {
        Api.notifications.pull().catch((err) => console.warn("[context] notification pull failed:", err));
      })
      .then((unsub) => {
        if (generation !== _scope_generation) return unsub();
        _notification_unsubscribe = unsub;
      })
      .catch((err) => console.warn("[context] watchUserNotifications failed:", err));

    // Tasks sent through the public API are added while the app is open (the first snapshot covers the backlog).
    scopeManager
      .watchUserInboxTasks((tasks) => {
        Api.inbox.drain(tasks).catch((err) => console.warn("[context] inbox drain failed:", err));
      })
      .then((unsub) => {
        if (generation !== _scope_generation) return unsub();
        _inbox_unsubscribe = unsub;
      })
      .catch((err) => console.warn("[context] watchUserInboxTasks failed:", err));

    _user_subscriptions.add(
      DB.user.subscribeOne$(user_id).subscribe((user) => {
        context.user = user;
      }),
    );
  } else {
    context.user = null;
  }

  _user_subscriptions.add(
    DB.settings.subscribeOne$(user_id || "device").subscribe((settings) => {
      context.settings = settings;
      applyLanguage(settings?.language);
    }),
  );

  // Reminders depend on the settings and on who is signed in (emits on subscribe, so also on sign-in / sign-out).
  _user_subscriptions.add(
    DB.settings
      .subscribeOne$(user_id || "device")
      .pipe(
        map((settings) => JSON.stringify(notificationSettings(settings))),
        distinctUntilChanged(),
      )
      .subscribe(() => {
        Api.notifications.schedule();
        Api.notifications.syncPush();
      }),
  );

  _user_subscriptions.add(
    DB.user_state.subscribeOne$(user_id || "device").subscribe((user_state) => {
      context.user_state = user_state;
    }),
  );
}

function notificationSettings(settings: DB.Settings | null) {
  return [
    settings?.notifications_enabled,
    settings?.present_task_reminder_enabled,
    settings?.present_task_reminder_time,
    settings?.past_task_reminder_enabled,
    settings?.past_task_reminder_time,
    settings?.language,
    settings?.push_notifications_enabled,
  ];
}

/**
 * Pulls remote state (memberships, invites, notifications) and flushes the sync queue.
 * Never throws - every step logs its own failure.
 */
function syncRemote(user_id: string | null, firebase_uid: string | null, reconcile: boolean) {
  return syncStatus.track(() => runRemoteSync(user_id, firebase_uid, reconcile));
}

async function runRemoteSync(user_id: string | null, firebase_uid: string | null, reconcile: boolean) {
  if (user_id && firebase_uid) {
    try {
      const scopes = reconcile ? await MembershipService.reconcileScopes(firebase_uid) : undefined;
      await MembershipService.sync(user_id, firebase_uid, scopes);
    } catch (err) {
      console.warn("[initApp] membership sync failed:", err);
    }

    await Promise.all([
      Api.invites.pull().catch((err) => console.warn("[initApp] invite pull failed:", err)),
      Api.notifications.pull().catch((err) => console.warn("[initApp] notification pull failed:", err)),
    ]);
  }

  try {
    await syncEngine.flush();
  } catch (err) {
    console.warn("[initApp] sync flush failed:", err);
  }
}

/**
 * A local session is only valid while Firebase still holds the same user; otherwise every Firestore call fails.
 * Users without a firebase_uid, or an unreadable Firebase state, are left alone.
 */
async function firebaseSessionMatches(user_id: string | null): Promise<boolean> {
  try {
    if (!user_id) throw Error("No User ID");

    const user_result = await DB.user.findById(user_id);
    const firebase_uid = user_result.ok ? user_result.value?.firebase_uid : null;
    if (!firebase_uid) return true;

    const current_uid = await firestore.getCurrentUid();
    return current_uid === firebase_uid;
  } catch (err) {
    console.warn("[initApp] Could not verify Firebase session:", err);
    return true;
  }
}

/**
 * App open only. Firebase Auth reloads its stored user from the server before it reports who is
 * signed in, which on a weak signal can take a minute, so this runs after the UI shows local data.
 * Sync waits for it: syncing with a Firebase user that is missing or changed would only fail.
 */
async function verifySessionThenSync(user_id: string | null, firebase_uid: string | null) {
  const is_session_matching = user_id ? await firebaseSessionMatches(user_id) : true;
  if (user_id && !is_session_matching) {
    // The user may have signed in or out while the check ran; then that flow owns the session.
    const session = await DB.session.get();
    if (!session.ok || session.value.user_id !== user_id) return;

    console.warn("[initApp] Firebase session missing or changed, signing out locally");
    await DB.session.update({ user_id: null });
    await initApp(null);
    return;
  }

  await syncRemote(user_id, firebase_uid, true);
}

let is_resume_listening = false;

/** The WebView can close the database while the app is in the background, so reopen it as soon as the app returns. */
function listenForResume() {
  if (is_resume_listening) return;
  is_resume_listening = true;

  App.addListener("resume", () => {
    DB.reopen().catch((err) => console.warn("[context] reopening DB on resume failed:", err));
  }).catch((err) => console.warn("[context] resume listener failed:", err));
}

/**
 * Call on app open (no argument) or explicitly after sign-in / sign-out (pass user_id or null).
 * - App open: reads the session, initialises app state, then wires subscriptions.
 * - Sign-in / sign-out: skips app-state init and re-wires subscriptions for the new user.
 */
export async function initApp(user_id?: string | null) {
  const is_app_open = user_id === undefined;

  let resolved_user_id: string | null;
  if (is_app_open) {
    const result = await DB.session.get();
    resolved_user_id = (result.ok && result.value.user_id) || null;
  } else {
    resolved_user_id = user_id;
  }

  // Ensure the correct settings document exists before subscribing.
  const settings_result = await DB.settings.getSettings(resolved_user_id ?? undefined);
  if (!settings_result.ok) {
    console.error("Failed to load settings:", settings_result.error);
  } else {
    context.settings = settings_result.value;
    await applyLanguage(settings_result.value.language);
  }

  // Ensure user state document exists before subscribing.
  const user_state_result = await DB.user_state.get(resolved_user_id || "device");
  if (!user_state_result.ok) {
    console.error("Failed to load user state:", user_state_result.error);
  } else {
    context.user_state = user_state_result.value;
  }

  const user_result = resolved_user_id ? await DB.user.findById(resolved_user_id) : null;
  const firebase_uid = user_result?.ok ? (user_result.value?.firebase_uid ?? null) : null;
  context.user = user_result?.ok ? (user_result.value as DB.User | null) : null;

  // Tasks made signed out, and ones that arrived with another device's owner id, become this user's.
  if (context.user) {
    await claimPersonalData(context.user.id).catch((err) =>
      console.warn("[initApp] claiming personal data failed:", err),
    );
  }

  // Groups and categories became lists; settle that before anything syncs.
  await migrateToLists();

  subscribeForUser(resolved_user_id);

  // Network sync is not needed to render. On app open it runs in the background, after the
  // Firebase session check (which waits on the network, so it must not hold up the task list);
  // after sign-in / sign-out callers expect fresh data, so it is awaited - but only briefly. A
  // Firestore call that never settles would otherwise hold the sign-in spinner open forever; the
  // sync keeps running in the background either way.
  if (is_app_open) {
    verifySessionThenSync(resolved_user_id, firebase_uid).catch((err) =>
      console.warn("[initApp] background session check failed:", err),
    );
  } else {
    await Promise.race([syncRemote(resolved_user_id, firebase_uid, false), wait(REMOTE_SYNC_TIMEOUT_MS)]);
  }

  if (is_app_open) {
    const app_state_result = await DB.app_state.getDevice();
    if (!app_state_result.ok) {
      console.error("Failed to get app state:", app_state_result.error);
    } else {
      const now = new Date().toISOString();
      let app_version = app_state_result.value.app_version;
      let device_id = app_state_result.value.device_id;

      try {
        const [app_info, device_info] = await Promise.all([
          App.getInfo().catch(() => ({ version: "unknown" })),
          Device.getId(),
        ]);
        app_version = app_info.version;
        device_id = device_info.identifier;
      } catch {
        // Running in browser / web — skip native APIs
      }

      const update_result = await DB.app_state.update({
        device_id,
        app_version,
        last_opened_at: now,
        open_count: app_state_result.value.open_count + 1,
      });

      // Set synchronously: the subscription below emits asynchronously and callers read app_state right after initApp.
      context.app_state = update_result.ok ? update_result.value : app_state_result.value;
    }

    listenForResume();

    _app_subscriptions.unsubscribe();
    _app_subscriptions = new Subscription();
    _app_subscriptions.add(
      DB.app_state.subscribeOne$("current").subscribe((app_state: DB.AppState | null) => {
        context.app_state = app_state;
      }),
    );

    // Tasks change locally and through sync pulls (which bypass the tables), so watch the collection itself.
    _app_subscriptions.add(DB.task.collection.$.subscribe(() => Api.notifications.schedule()));
    // Completing or reopening a project hides or shows its open tasks' reminders.
    _app_subscriptions.add(DB.list.collection.$.subscribe(() => Api.notifications.schedule()));
    Api.notifications.listenForTaps().catch((err) => console.warn("[initApp] notification tap listener failed:", err));
    Api.notifications.listenForPush().catch((err) => console.warn("[initApp] push listener failed:", err));
  }
}

/** Runs logic/migrations/2_3 once per device. A failure is retried on the next start. */
async function migrateToLists() {
  const state = await DB.app_state.getDevice();
  if (!state.ok || state.value.migration_2_complete) return;

  // Table writes read the device id from the app state, which initApp otherwise only loads later.
  context.app_state = state.value;
  try {
    await runListMigration();
    const updated = await DB.app_state.update({ migration_2_complete: true });
    if (updated.ok) context.app_state = updated.value;
  } catch (err) {
    console.error("[initApp] list migration failed:", err);
  }
}
