// See https://svelte.dev/docs/kit/types#app.d.ts
// for information about these interfaces
declare global {
  namespace App {
    // interface Error {}
    // interface Locals {}
    // interface PageData {}
    // interface PageState {}
    // interface Platform {}
  }

  namespace Domain {
    interface User {
      email_address: string;
      google_id: string;
      firebase_uid?: string;
      name: string;
      avatar?: string;
    }

    interface Settings {
      user_id: string;

      theme: "light" | "dark" | "system";
      notifications_enabled: boolean;
      push_notifications_enabled?: boolean; // invites, group and task updates from other users; on unless false
      present_task_reminder_enabled: boolean;
      present_task_reminder_time: string | null; // e.g. "09:00"
      past_task_reminder_enabled: boolean;
      past_task_reminder_time: string | null; // e.g. "09:00"

      automatic_backup: boolean;

      text_size: "sm" | "md" | "lg";
      language?: "af" | "en";
    }

    interface Task {
      name: string;
      archived: boolean;
      description?: string;
      completed: number;
      completed_at: string | null;
      due_date: string | null; // e.g. "2024-12-31 23:59"
      start_date: string | null; // e.g. "2024-12-01 09:00"
      repeat_interval: string;
      repeat_specific_days: (0 | 1 | 2 | 3 | 4 | 5 | 6)[];
      repeat_interval_number: number;
      important: boolean;
      assigned_firebase_uid?: string | null;
      photo_ids?: string[];
      /** Items to tick off inside the task. */
      checklist?: ChecklistItem[];
      /** The task in the same list this one waits on (a chain: B waits on A). */
      after_task_id?: string | null;

      /** The list the task is in; null is the Inbox. */
      list_id?: string | null;
      /** The scope the task syncs in: the list's scope (null for a private list or the Inbox). */
      scope_id?: string | null;
    }

    interface ChecklistItem {
      id: string;
      text: string;
      done: boolean;
    }

    interface List {
      name: string;
      description?: string;
      /** Null while the list is private; the list's own id once it is shared. */
      scope_id?: string | null;
      /** A list with an end: a project. */
      completable?: boolean;
      /** YYYY-MM-DD; only on a completable list. */
      target_date?: string | null;
      /** Set once the project is completed by hand. */
      completed_at?: string | null;
      /** An id from LIST_ICONS; null: the first letter of the name. */
      icon?: string | null;
      /** An id from LIST_COLORS; null: grey. */
      color?: string | null;
    }

    interface Member {
      // Belongs to the scope_id of a shared list (= list id)
      firebase_uid: string;
      role: "admin" | "member";
      // Set by the member self: then only tasks assigned to them show on their home page, not those for anyone.
      inactive?: boolean;
    }

    interface SyncQueueItem {
      table_name: string;
      entity_id: string;
      scope_id: string;

      op: "upsert" | "delete";

      attempts: number;
      last_attempt_at?: number;
    }

    interface Contact {
      user_id: string;
      firebase_uid: string;
      relationship_id: string;
      name: string | null;
      avatar_url: string | null;
      email_address: string | null;
    }

    interface ContactInvite {
      relationship_id: string;
      from_firebase_uid: string;
      to_firebase_uid: string;
      status: "pending" | "accepted" | "rejected" | "cancelled";
      responded_at: string | null;
    }

    type NotificationType =
      | "invite_received"
      | "invite_accepted"
      | "group_added"
      | "group_removed"
      | "group_deleted"
      | "user_left_group"
      | "list_completed"
      | "task_unblocked"
      | "task_assigned"
      | "task_completed"
      | "mentioned";

    interface Notification {
      user_id: string;
      type: NotificationType;
      title: string;
      body: string;
      read_at: string | null;
      data: Record<string, unknown>;
    }
  }

  namespace DB {
    // Indicates who is logged in.
    interface Session {
      id: "current";
      user_id: string | null;
    }

    // Device info and app usage stats - not user specific.
    interface AppState {
      id: "current";
      device_id: string;
      last_opened_at: string;
      open_count: number;
      migration_1_complete?: boolean;
      /** Groups and categories became lists (logic/migrations/2_3). */
      migration_2_complete?: boolean;
      home_mode?: HomeMode;
      app_version: string;
      updated_at: string;
    }

    // User-specific app state, like the last sync time, etc.
    interface UserState {
      id: string; // primary key — same value as user_id
      user_id: string;
      active_scopes: string[];
      sync_cursors: Record<string, string>; // scope_id → ISO timestamp
      last_opened_at: string;
      open_count: number;
      last_rate_prompt_at: string;
      last_backed_up: string;
      rate_prompt_count: number;
      has_rated: boolean;
      fcm_token?: string; // push token of this device for this user ("" = none)
      fcm_token_updated_at?: string;
      home_mode?: HomeMode;
      updated_at: string;
    }

    interface MetaDataShared {
      id: string;

      created_at: string;
      updated_at: string;

      version: number;
      device_id: string;

      owner_id: string;
      scope_id: string | null; // null for personal documents; a shared list's id for its documents.

      soft_deleted?: boolean;
    }

    /** Documents merged per field: when each field last changed (see sync/field-times.ts). */
    interface FieldTimes {
      field_times?: Record<string, string>;
    }

    interface MetaDataPrivate {
      id: string;

      created_at: string;
      updated_at: string;

      owner_id: string;
    }

    type List = DB.MetaDataShared & DB.FieldTimes & Domain.List;
    type Task = DB.MetaDataShared & DB.FieldTimes & Domain.Task;

    // Join table between a shared list and a user
    type Member = DB.MetaDataShared & Domain.Member;
    type Contact = DB.MetaDataPrivate & Domain.Contact;

    interface ContactInvite {
      id: string;
      relationship_id: string;
      /** Local only (never synced): name the sender chose for the invitee, copied to the contact on acceptance. */
      contact_name?: string | null;
      from_firebase_uid: string;
      from_email: string;
      to_firebase_uid: string;
      to_email: string;
      status: "pending" | "accepted" | "rejected" | "cancelled";
      created_at: string;
      updated_at: string;
      responded_at: string | null;
    }

    type NotificationType = Domain.NotificationType;

    interface Notification extends Domain.Notification {
      id: string;
      created_at: string;
      updated_at: string;
    }
    // Basic User info - could be the device (before any logins).
    type User = DB.MetaDataPrivate & Partial<DB.MetaDataShared> & Domain.User;
    // User preferences - could be the device (before any logins).
    type Settings = DB.MetaDataPrivate & Domain.Settings;
    type SyncQueueItem = DB.MetaDataPrivate & Domain.SyncQueueItem;
  }

  type HomeMode = "all" | "now";

  type Result<T = void> = T extends void
    ? { ok: true } | { ok: false; error: string; status_code?: number }
    : { ok: true; value: T } | { ok: false; error: string; status_code?: number };
  type AsyncResult<T = void> = Promise<Result<T>>;

  namespace AL {
    /** A task sent through the public API, waiting in users/{uid}/inbox_tasks until the app adds it. */
    type InboxTask = {
      id: string;
      name: string;
      description: string;
      due_date: string | null;
      start_date: string | null;
      important: boolean;
      /** A list the user can see, or null for the Inbox. */
      list_id: string | null;
      /** Missing on inbox docs written before the API supported repeats. */
      repeat_interval?: string;
      repeat_interval_number?: number;
      repeat_specific_days?: (0 | 1 | 2 | 3 | 4 | 5 | 6)[];
      created_at: string;
    };

    /** users/{uid}/api_keys/{id}; `id` is the sha256 of the key's secret. */
    type ApiKey = {
      id: string;
      label: string;
      prefix: string;
      created_at: string;
      last_used_at?: string;
    };

    type Notification = {
      id: number;
      title: string;
      body: string;
      at: Date;
      /** Data returned when the notification is tapped. */
      extra?: { task_id?: string; type?: string };
    };
    // App Logic
    type TaskPhoto = {
      id: string; // File name
      filepath: string; // Path to the photo file.
      webview_path?: string; // Optional webview path for displaying the photo.
    };

    /** An entry in a list picker or filter. The Inbox has id `INBOX_ID`. */
    interface ListOption {
      id: string;
      name: string;
      task_count: number;
      is_shared: boolean;
      /** The list's own icon and colour (logic/list-style.ts); both null for the Inbox. */
      icon: string | null;
      color: string | null;
    }

    interface MainPageTask {
      id: string;
      time_group_number: number;
      name: string;
      list_id?: string | null;
      is_for_someone_else?: boolean;
      is_do_now?: boolean;
      is_ongoing: boolean;
      is_past: boolean;
      onclick: () => void;
      onlongpress: () => void;
      /** `highlight` shows after the label in its own colour, e.g. the task's name in "waits on <task>". */
      pills: { type: "round" | "square"; label: string; highlight?: string; pre_icon?: string; post_icon?: string }[];
      top_right_icons?: { name: string }[];
    }

    interface DonePageTask {
      id: string;
      name: string;
      completed_count: number;
      pills: { type: "round" | "square"; label: string; pre_icon?: string; post_icon?: string }[];
    }

    interface TaskPhoto {
      id: string;
      filepath: string;
      webview_path?: string;
    }

    /**
     * A profile from any social provider. `name` and `email` are optional because Apple
     * returns the name only on first sign-in and withholds the real email when the user
     * chooses Hide My Email.
     */
    interface SocialUserProfile {
      id: string;
      name?: string;
      email?: string;
      avatar?: string;
      id_token?: string;
      access_token?: string;
      /** Apple only: the unhashed nonce, which Firebase needs to verify the identity token. */
      raw_nonce?: string;
    }

    interface ContactListItem {
      id: string;
      firebase_uid: string;
      relationship_id: string;
      name: string | null;
      email_address: string | null;
      avatar_url: string | null;
    }

    interface ContactInviteListItem {
      id: string;
      relationship_id: string;
      from_firebase_uid: string;
      from_email: string;
      to_firebase_uid: string;
      to_email: string;
      status: "pending" | "accepted" | "rejected" | "cancelled";
      is_incoming: boolean;
      other_email: string;
    }

    interface ListListItem {
      id: string;
      name: string;
      description?: string;
      owner_id: string;
      is_shared: boolean;
      /** Open tasks. */
      task_count: number;
      /** Completed tasks; with task_count, a project's progress. */
      done_count: number;
      completable: boolean;
      target_date: string | null;
      completed_at: string | null;
      icon: string | null;
      color: string | null;
      members: { name: string; is_admin?: boolean; is_me?: boolean }[];
      /** I marked myself inactive in this shared list: only my own tasks of it show on my home page. */
      is_inactive: boolean;
    }
  }
}

export {};
