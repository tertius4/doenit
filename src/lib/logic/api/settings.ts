import { PUBLIC_APP_STORE_URL, PUBLIC_GOOGLE_PLAY_STORE_URL } from "$env/static/public";
import { context } from "$logic/context.svelte";
import { Device } from "@capacitor/device";
import { Browser } from "@capacitor/browser";
import { Capacitor } from "@capacitor/core";
import { apiLogger } from "$lib";
import DB from "$lib/domain/db";

export const update = apiLogger(updateSettingsHandler);
export const setHomeMode = apiLogger(setHomeModeHandler);
export const openStorePage = apiLogger(openStorePageHandler);
export const email = apiLogger(sendSupportEmailHandler);

async function updateSettingsHandler(settings: Partial<Domain.Settings>): AsyncResult {
  if (settings.language) {
    if (!["af", "en"].includes(settings.language)) {
      return { ok: false, error: "Invalid language" };
    }
  }

  if (settings.theme) {
    if (!["light", "dark", "system"].includes(settings.theme)) {
      return { ok: false, error: "Invalid theme" };
    }
  }

  if (settings.text_size) {
    if (!["sm", "md", "lg"].includes(settings.text_size)) {
      return { ok: false, error: "Invalid text size" };
    }
  }

  if (settings.notifications_enabled !== undefined && typeof settings.notifications_enabled !== "boolean") {
    return { ok: false, error: "Invalid notifications enabled" };
  }

  // Turning the master switch on with both reminders off would do nothing: restore the defaults.
  if (settings.notifications_enabled) {
    const current = context.settings;
    const present = settings.present_task_reminder_enabled ?? current.present_task_reminder_enabled;
    const past = settings.past_task_reminder_enabled ?? current.past_task_reminder_enabled;
    if (!present && !past) settings.present_task_reminder_enabled = true;
  }

  const result = await DB.settings.update(context.settings.id, settings);
  if (!result.ok) {
    console.error("Failed to update settings:", result.error);

    return result;
  }

  return { ok: true };
}

async function setHomeModeHandler(mode: HomeMode): AsyncResult {
  if (!["now", "all"].includes(mode)) return { ok: false, error: "Invalid home mode" };

  const result = context.user
    ? await DB.user_state.update(context.user.id, { home_mode: mode })
    : await DB.app_state.update({ home_mode: mode });

  return result.ok ? { ok: true } : result;
}

async function openStorePageHandler(): AsyncResult {
  try {
    // An iOS build must never send the user to Google Play.
    const url = Capacitor.getPlatform() === "ios" ? PUBLIC_APP_STORE_URL : PUBLIC_GOOGLE_PLAY_STORE_URL;

    if (Capacitor.isNativePlatform()) {
      Browser.open({ url });
    } else {
      window.open(url, "_blank");
    }

    return { ok: true };
  } catch (error) {
    const message = error instanceof Error ? error.message : JSON.stringify(error);
    return { ok: false, error: message };
  }
}

async function sendSupportEmailHandler(): AsyncResult<string> {
  const SUPPORT_EMAIL = "doenitapp@gmail.com";
  const deviceInfo = await Device.getInfo();
  const os = `${deviceInfo.operatingSystem} ${deviceInfo.osVersion}`;
  const device = `${deviceInfo.manufacturer} ${deviceInfo.model} - ${os}`;
  const subject = encodeURIComponent(`Fout in Doenit ${context.app_state.app_version} - ${device}`);
  return { ok: true, value: `mailto:${SUPPORT_EMAIL}?subject=${subject}` };
}
