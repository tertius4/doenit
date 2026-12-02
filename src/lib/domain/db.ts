import { addRxPlugin, createRxDatabase } from "rxdb";
import { RxDBMigrationSchemaPlugin } from "rxdb/plugins/migration-schema";
import { RxDBUpdatePlugin } from "rxdb/plugins/update";
import { getRxStorageDexie } from "rxdb/plugins/storage-dexie";
import { wrappedValidateAjvStorage } from "rxdb/plugins/validate-ajv";

import * as schema from "./schema";
import * as tables from "./tables";
import * as env from "$env/static/public";
import { keepReopenable, reopenClosed } from "./reopen";

type tables =
  | tables.task
  | tables.user
  | tables.settings
  // | tables.session
  // | tables.app_state
  // | tables.user_state
  | tables.contact
  | tables.contact_invite
  | tables.notification
  | tables.list
  | tables.member
  | tables.sync_queue;

class DBClass {
  private is_initialized = false;

  private _user: tables.user | undefined;
  private _task: tables.task | undefined;
  private _settings: tables.settings | undefined;
  private _session: tables.session | undefined;
  private _app_state: tables.app_state | undefined;
  private _user_state: tables.user_state | undefined;
  private _contact: tables.contact | undefined;
  private _contact_invite: tables.contact_invite | undefined;
  private _notification: tables.notification | undefined;
  private _list: tables.list | undefined;
  private _member: tables.member | undefined;
  private _sync_queue: tables.sync_queue | undefined;

  async init() {
    if (this.is_initialized) return;

    const db = await initDB();

    this._task = new tables.task(db.collections.task);
    this._user = new tables.user(db.collections.user);
    this._settings = new tables.settings(db.collections.settings);
    this._session = new tables.session(db.collections.session);
    this._app_state = new tables.app_state(db.collections.app_state);
    this._user_state = new tables.user_state(db.collections.user_state);
    this._contact = new tables.contact(db.collections.contact);
    this._contact_invite = new tables.contact_invite(db.collections.contact_invite);
    this._notification = new tables.notification(db.collections.notification);
    this._list = new tables.list(db.collections.list);
    this._member = new tables.member(db.collections.member);
    this._sync_queue = new tables.sync_queue(db.collections.sync_queue);
    this.is_initialized = true;
  }

  /** Reopens connections the WebView closed while the app was in the background. */
  async reopen() {
    if (!this.is_initialized) return;

    await reopenClosed();
  }

  private get _collectionMap(): Record<string, any> {
    return {
      task: this._task,
      user: this._user,
      settings: this._settings,
      contact: this._contact,
      contact_invite: this._contact_invite,
      notification: this._notification,
      list: this._list,
      member: this._member,
      sync_queue: this._sync_queue,
    };
  }

  get collectionNames(): string[] {
    return Object.keys(this._collectionMap);
  }

  getCollection<T extends tables>(name: T["collection"]["name"]): T | undefined {
    return this._collectionMap[name];
  }

  get task() {
    if (!this._task) throw new Error("DB not initialized");
    return this._task;
  }

  get user() {
    if (!this._user) throw new Error("DB not initialized");
    return this._user;
  }

  get settings() {
    if (!this._settings) throw new Error("DB not initialized");
    return this._settings;
  }

  get session() {
    if (!this._session) throw new Error("DB not initialized");
    return this._session;
  }

  get app_state() {
    if (!this._app_state) throw new Error("DB not initialized");
    return this._app_state;
  }

  get user_state() {
    if (!this._user_state) throw new Error("DB not initialized");
    return this._user_state;
  }

  get contact() {
    if (!this._contact) throw new Error("DB not initialized");
    return this._contact;
  }

  get contact_invite() {
    if (!this._contact_invite) throw new Error("DB not initialized");
    return this._contact_invite;
  }

  get notification() {
    if (!this._notification) throw new Error("DB not initialized");
    return this._notification;
  }

  get list() {
    if (!this._list) throw new Error("DB not initialized");
    return this._list;
  }

  get member() {
    if (!this._member) throw new Error("DB not initialized");
    return this._member;
  }

  get sync_queue() {
    if (!this._sync_queue) throw new Error("DB not initialized");
    return this._sync_queue;
  }
}

const DB = new DBClass();
export default DB;

async function initDB() {
  addRxPlugin(RxDBMigrationSchemaPlugin);
  addRxPlugin(RxDBUpdatePlugin);
  if (env.PUBLIC_ENVIRONMENT === "development") {
    const { RxDBDevModePlugin } = await import("rxdb/plugins/dev-mode");
    addRxPlugin(RxDBDevModePlugin);
  }

  // TODO XXX: Migrate tasks and categories from "doenitDb".
  const DB = await createRxDatabase({
    name: "doenit-db",
    multiInstance: false,
    storage: wrappedValidateAjvStorage({
      storage: getRxStorageDexie({
        allowEmptyDB: true,
        onCreate: keepReopenable,
      }),
    }),
  });

  const collections = await DB.addCollections({
    user: { schema: schema.user },
    // Version 1 adds the optional push_notifications_enabled: documents are unchanged.
    settings: { schema: schema.settings, migrationStrategies: { 1: (doc) => doc } },
    task: {
      schema: schema.task,
      migrationStrategies: {
        1: (doc) => ({ ...doc, assigned_firebase_uid: doc.assigned_user_id ?? null }),
        // Version 2 adds the optional field_times: documents are unchanged.
        2: (doc) => doc,
        // Version 3 replaces category_id with list_id. Lists keep the id of the category or group they came from;
        // logic/migrations/2_3 settles which list each task ends up in.
        3: ({ category_id, ...doc }) => ({
          ...doc,
          list_id: category_id && category_id !== "default" ? category_id : (doc.scope_id ?? null),
        }),
        // Version 4 adds the checklist.
        4: (doc) => ({ ...doc, checklist: [] }),
        // Version 5 adds after_task_id: no task waits on another yet.
        5: (doc) => ({ ...doc, after_task_id: null }),
      },
    },
    session: { schema: schema.session },
    app_state: {
      schema: schema.app_state,
      migrationStrategies: {
        1: (doc) => ({ ...doc, migration_1_complete: false }),
        // Version 2 adds the optional home_mode: documents are unchanged.
        2: (doc) => doc,
        // Version 3 adds migration_2_complete: false until logic/migrations/2_3 has run.
        3: (doc) => ({ ...doc, migration_2_complete: false }),
      },
    },
    // Version 1 adds the optional fcm_token fields and version 2 the optional home_mode: documents are unchanged.
    user_state: { schema: schema.user_state, migrationStrategies: { 1: (doc) => doc, 2: (doc) => doc } },

    // Version 1 only adds indexes: documents are unchanged.
    contact: { schema: schema.contact, migrationStrategies: { 1: (doc) => doc } },
    // Version 2 adds the optional local-only contact_name: documents are unchanged.
    contact_invite: { schema: schema.contact_invite, migrationStrategies: { 1: (doc) => doc, 2: (doc) => doc } },
    // Versions 1 to 3 only widen the type enum: documents are unchanged.
    notification: {
      schema: schema.notification,
      migrationStrategies: { 1: (doc) => doc, 2: (doc) => doc, 3: (doc) => doc },
    },
    // Version 1 makes a list completable (a project): existing lists are not. Version 2 adds an icon and a colour.
    list: {
      schema: schema.list,
      migrationStrategies: {
        1: (doc) => ({ ...doc, completable: false, target_date: null, completed_at: null }),
        2: (doc) => ({ ...doc, icon: null, color: null }),
      },
    },
    // Version 1 adds the optional inactive: documents are unchanged.
    member: { schema: schema.member, migrationStrategies: { 1: (doc) => doc } },
    sync_queue: { schema: schema.sync_queue },
  });

  for (const name of [
    "settings",
    "task",
    "user",
    "contact",
    "contact_invite",
    "notification",
    "list",
    "member",
    "user_state",
    "app_state",
  ] as const) {
    const col = collections[name] as any;
    const needed = await col.migrationNeeded();
    if (needed) {
      console.log(`${name} migration needed - starting migration`);
      await col.migratePromise(1000);
      console.log(`${name} migration completed`);
    }
  }

  return DB;
}
