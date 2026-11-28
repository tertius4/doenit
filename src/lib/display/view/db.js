/* eslint-disable @typescript-eslint/no-unused-vars -- `list` is the caller's output array, filled by the subscription */
import DB from "$domain/db";
import { map, tap } from "rxjs";

/** @typedef {import("rxjs").Subscription} Subscription */

/**
 * @param {Record<string, any>[]} list
 * @returns {() => void}
 */
export function users(list) {
  /** @type {Subscription} */
  let subscription = DB.user
    .subscribe$()
    .pipe(
      map((users) => users),
      tap((data) => (list = data)),
    )
    .subscribe();

  return () => subscription?.unsubscribe();
}

/**
 * @param {Record<string, any>[]} list
 * @returns {() => void}
 */
export function lists(list) {
  /** @type {Subscription} */
  let subscription = DB.list
    .subscribe$()
    .pipe(
      map((lists) => lists),
      tap((data) => (list = data)),
    )
    .subscribe();

  return () => subscription?.unsubscribe();
}

/**
 * @param {Record<string, any>[]} list
 * @returns {() => void}
 */
export function tasks(list) {
  /** @type {Subscription} */
  let subscription = DB.task
    .subscribe$()
    .pipe(
      map((tasks) => tasks),
      tap((data) => (list = data)),
    )
    .subscribe();

  return () => subscription?.unsubscribe();
}

/**
 * @param {Record<string, any>[]} list
 * @returns {() => void}
 */
export function sync_queues(list) {
  /** @type {Subscription} */
  let subscription = DB.sync_queue
    .subscribe$()
    .pipe(
      map((sync_queues) => sync_queues),
      tap((data) => (list = data)),
    )
    .subscribe();

  return () => subscription?.unsubscribe();
}
