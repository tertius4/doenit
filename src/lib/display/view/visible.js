import DB from "$lib/domain/db";
import { context } from "$logic/context.svelte";
import { visibleSelector } from "$domain/sync/scopes";
import { distinctUntilChanged, map, of, switchMap } from "rxjs";

/**
 * Like `table.subscribe$(query)`, limited to what the current user may see (see visibleSelector in scopes.ts). Re-queries when the
 * user's memberships change, so shared tasks appear and disappear with their list.
 * @template T
 * @param {{ subscribe$: (query: any) => import("rxjs").Observable<T[]> }} table
 * @param {{ selector?: Record<string, any>, sort?: any[] }} [query]
 * @returns {import("rxjs").Observable<T[]>}
 */
export function visible$(table, query = {}) {
  const user_id = context.user?.id ?? null;

  return DB.user_state.subscribeOne$(user_id || "device").pipe(
    map((state) => state?.active_scopes ?? []),
    distinctUntilChanged((a, b) => a.length === b.length && a.every((id, i) => id === b[i])),
    switchMap((scopes) =>
      table.subscribe$({ ...query, selector: { $and: [query.selector ?? {}, visibleSelector(user_id, scopes)] } }),
    ),
  );
}

/**
 * The ids of the shared lists where the current user marked themselves inactive: their tasks for anyone stay off the
 * home page. Empty when signed out.
 * @returns {import("rxjs").Observable<Set<string>>}
 */
export function inactiveLists$() {
  const firebase_uid = context.user?.firebase_uid;
  if (!firebase_uid) return of(/** @type {Set<string>} */ (new Set()));

  const selector = { firebase_uid, inactive: true, soft_deleted: { $ne: true } };
  return DB.member.subscribe$({ selector }).pipe(map((members) => new Set(members.map((m) => m.scope_id ?? ""))));
}
