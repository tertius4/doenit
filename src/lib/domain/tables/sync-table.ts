import type { RxCollection } from "$lib/logic/chunk/rxdb";
import BaseTable from "./base-table";
import { context } from "$logic/context.svelte";
import { err } from "$lib";
import { SyncQueue } from "$domain/sync/SyncQueue";
import { PERSONAL_TABLES, personalScope } from "$domain/sync/scopes";
import { stampChanges } from "$domain/sync/field-times";

export default class Table<T> extends BaseTable<T & DB.MetaDataShared> {
  constructor(collection: RxCollection<T & DB.MetaDataShared>) {
    super(collection);
  }

  /** Inserts a fully-formed document directly, bypassing the sync queue. Use for applying remote changes. */
  async createRaw(item: T & DB.MetaDataShared): AsyncResult<T & DB.MetaDataShared> {
    try {
      if (!item) throw new Error("[Table] Item is required");
      return await super.create(item);
    } catch (error) {
      const message = error instanceof Error ? error.message : JSON.stringify(error);
      return err(message) as Result<T & DB.MetaDataShared>;
    }
  }

  /** Updates a document directly, bypassing the sync queue. Use for applying remote changes. */
  async updateRaw(id: string, changes: Partial<T & DB.MetaDataShared>): AsyncResult<T & DB.MetaDataShared> {
    try {
      const result = await super.update(id, changes);
      return result as Result<T & DB.MetaDataShared>;
    } catch (error) {
      const message = error instanceof Error ? error.message : JSON.stringify(error);
      return { ok: false, error: message } as Result<T & DB.MetaDataShared>;
    }
  }

  async create(item: T): AsyncResult<T & DB.MetaDataShared> {
    try {
      if (!item) throw new Error("[Table] Item is required");

      const date = new Date().toISOString();
      const result = await super.create({
        id: crypto.randomUUID(),
        created_at: date,
        updated_at: date,
        soft_deleted: false,
        version: 0,
        owner_id: context.user?.id || "device",
        device_id: context.app_state.device_id,
        ...item,
      } as T & DB.MetaDataShared);

      if (!result.ok) return result;

      const doc = result.value as T & DB.MetaDataShared;
      await this.afterWrite(doc);

      return { ok: true, value: doc } as Result<T & DB.MetaDataShared>;
    } catch (error) {
      const message = error instanceof Error ? error.message : JSON.stringify(error);
      return err(message) as Result<T & DB.MetaDataShared>;
    }
  }

  async createMany(items: T[]): AsyncResult<(T & DB.MetaDataShared)[]> {
    try {
      if (!items.length) return { ok: true, value: [] };

      const date = new Date().toISOString();
      const new_items = items.map((item) => ({
        id: crypto.randomUUID(),
        created_at: date,
        updated_at: date,
        soft_deleted: false,
        version: 0,
        owner_id: context.user?.id || "device",
        device_id: context.app_state.device_id,
        ...item,
      })) as (T & DB.MetaDataShared)[];

      const result = await super.createMany(new_items);
      if (!result.ok) return result;

      await this.afterWriteMany(result.value);

      return { ok: true, value: result.value } as Result<(T & DB.MetaDataShared)[]>;
    } catch (e) {
      const message = e instanceof Error ? e.message : JSON.stringify(e);
      return { ok: false, error: message };
    }
  }

  async update(id: string, changes: Partial<T>): AsyncResult<T & DB.MetaDataShared> {
    if (!Object.keys(changes).length) {
      return err("[Table] No changes provided") as Result<T & DB.MetaDataShared>;
    }

    try {
      const doc = await this.collection.findOne(id).exec();
      if (!doc)
        return err(`[Table] Cannot update: document with id "${id}" not found`) as Result<T & DB.MetaDataShared>;

      const currentDoc = doc.toJSON() as T & DB.MetaDataShared;
      const now = new Date().toISOString();
      const result = await super.update(id, {
        ...changes,
        ...this.fieldTimes(currentDoc, changes, now),
        updated_at: now,
        version: currentDoc.version + 1,
      } as Partial<T & DB.MetaDataShared>);
      if (!result.ok) return result;

      const updatedDoc = result.value as T & DB.MetaDataShared;
      await this.afterWrite(updatedDoc);

      return result;
    } catch (error) {
      const message = error instanceof Error ? error.message : JSON.stringify(error);
      return { ok: false, error: message } as Result<T & DB.MetaDataShared>;
    }
  }

  async remove(id: string): AsyncResult {
    const result = await this.update(id, { soft_deleted: true } as unknown as Partial<T>);
    if (!result.ok) return result;

    return { ok: true };
  }

  /** Soft-deletes many documents with one read and one batched queue write (instead of N finds + N enqueues). */
  async removeMany(ids: string[]): AsyncResult {
    try {
      const unique_ids = [...new Set(ids)];
      if (!unique_ids.length) return { ok: true };

      const docs = await this.collection.find({ selector: { id: { $in: unique_ids } } } as any).exec();
      if (docs.length !== unique_ids.length) {
        return err("[Table] Cannot remove: some documents were not found");
      }

      const date = new Date().toISOString();
      const updated = await Promise.all(
        docs.map((doc) =>
          doc.incrementalModify((data: any) => ({
            ...data,
            ...this.fieldTimes(data, { soft_deleted: true }, date),
            soft_deleted: true,
            updated_at: date,
            version: (data.version ?? 0) + 1,
          })),
        ),
      );

      await this.afterWriteMany(updated.map((doc) => doc.toJSON() as T & DB.MetaDataShared));
      return { ok: true };
    } catch (error) {
      const message = error instanceof Error ? error.message : JSON.stringify(error);
      return err(message);
    }
  }

  /**
   * Marks `fields` of the given documents as changed now and queues them, without changing their values. For values
   * written outside `update` (a schema migration), so the per-field merge treats them as the newest.
   */
  async markChanged(ids: string[], fields: string[]): AsyncResult {
    try {
      const unique_ids = [...new Set(ids)];
      if (!unique_ids.length) return { ok: true };

      const docs = await this.collection.find({ selector: { id: { $in: unique_ids } } } as any).exec();
      const date = new Date().toISOString();
      const updated = await Promise.all(
        docs.map((doc) =>
          doc.incrementalModify((data: any) => ({
            ...data,
            field_times: { ...(data.field_times ?? {}), ...Object.fromEntries(fields.map((field) => [field, date])) },
            updated_at: date,
            version: (data.version ?? 0) + 1,
          })),
        ),
      );

      await this.afterWriteMany(updated.map((doc) => doc.toJSON() as T & DB.MetaDataShared));
      return { ok: true };
    } catch (error) {
      const message = error instanceof Error ? error.message : JSON.stringify(error);
      return err(message);
    }
  }

  private async afterWriteMany(docs: (T & DB.MetaDataShared)[]) {
    const items = docs
      .map((doc) => ({ doc, scope_id: this.syncScope(doc) }))
      .filter(({ scope_id }) => scope_id)
      .map(({ doc, scope_id }) => ({
        table_name: this.collection.name,
        entity_id: doc.id,
        scope_id: scope_id!,
        op: (doc.soft_deleted ? "delete" : "upsert") as "delete" | "upsert",
      }));

    if (items.length) {
      await SyncQueue.enqueueMany(items);
    }
  }

  private async afterWrite(doc: T & DB.MetaDataShared) {
    const scope_id = this.syncScope(doc);
    if (!scope_id) return;

    await SyncQueue.enqueue({
      table_name: this.collection.name,
      entity_id: doc.id,
      scope_id,
      op: doc.soft_deleted ? "delete" : "upsert",
    });
  }

  /**
   * `{ field_times }` with the fields this write changes stamped,
   * for collections that merge per field (see field-times.ts).
   */
  private fieldTimes(before: Record<string, any>, changes: Record<string, any>, now: string) {
    if (!("field_times" in this.collection.schema.jsonSchema.properties)) return {};

    return { field_times: stampChanges(before, { ...before, ...changes }, now) };
  }

  /** The scope a write is pushed to: its own, or the personal scope while device sync is on. Null means local only. */
  private syncScope(doc: T & DB.MetaDataShared): string | null {
    if (doc.scope_id) return doc.scope_id;

    const uid = context.user?.firebase_uid;
    const is_personal_table = PERSONAL_TABLES.includes(this.collection.name);
    if (!uid || doc.owner_id !== context.user?.id || !is_personal_table) {
      return null;
    }

    const scope_id = personalScope(uid);
    return context.active_scopes.includes(scope_id) ? scope_id : null;
  }
}
