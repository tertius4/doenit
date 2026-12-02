import { logApiExecutionTime } from "$logic/index.remote";
import DateUtil from "$display/date-util";

const REPEAT_INTERVALS: Record<string, (arg0: { date: Date; num?: number; specific_days?: number[] }) => number> = {
  daily: ({ date, num = 1 }) => date.setDate(date.getDate() + 1 * num),
  workdaily: ({ date }) => {
    const new_date = new Date(date);
    const day_of_week = new_date.getDay();
    if (day_of_week === 5) return date.setDate(date.getDate() + 3); // Friday -> Monday
    if (day_of_week === 6) return date.setDate(date.getDate() + 2); // Saturday -> Monday
    return date.setDate(date.getDate() + 1);
  },
  weekly: ({ date, num = 1 }) => date.setDate(date.getDate() + 7 * num),
  weekly_custom_days: ({ date, specific_days = [] }) => {
    if (!specific_days.length) return date.setDate(date.getDate() + 7);

    const currentDay = date.getDay();
    let daysToAdd = 7;

    for (let i = 1; i <= 7; i++) {
      const checkDay = (currentDay + i) % 7;
      if (specific_days.includes(checkDay)) {
        daysToAdd = i;
        break;
      }
    }

    return date.setDate(date.getDate() + daysToAdd);
  },
  monthly: ({ date, num = 1 }) => date.setMonth(date.getMonth() + 1 * num),
  yearly: ({ date, num = 1 }) => date.setFullYear(date.getFullYear() + 1 * num),
};

/** Wait at minimum of a specified amount of time after the given promise is given. */
export function waitAtLeast(promise: () => Promise<any>, ms: number): Promise<void> {
  return new Promise((resolve) => {
    const start = Date.now();
    promise().then(() => {
      const elapsed = Date.now() - start;
      const remaining = Math.max(0, ms - elapsed);
      setTimeout(resolve, remaining);
    });
  });
}

export function wait(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export function ok<T = void>(value?: T): Result<T> {
  return { ok: true, value } as Result<T>;
}

export function err<T = void>(error: string): Result<T> {
  return { ok: false, error } as Result<T>;
}

/**
 * Wraps an asynchronous function to log its execution time.
 */
export function apiLogger<T extends (...args: any[]) => Promise<any>>(fn: T) {
  return async (...args: Parameters<T>): Promise<Awaited<ReturnType<T>>> => {
    try {
      const start_time = Date.now();
      const result = await fn(...args);
      const elapsed = Date.now() - start_time;
      logApiExecutionTime({ fn_name: fn.name, elapsed, args });
      return result;
    } catch (error) {
      const error_message = error instanceof Error ? error.message : String(error);
      console.error(`Error in ${fn.name}: ${error_message}`);
      return err(error_message) as Awaited<ReturnType<T>>;
    }
  };
}

/**
 * Wraps a synchronous function to log its execution time.
 */
export function syncApiLogger<T extends (...args: any[]) => any>(fn: T): (...args: Parameters<T>) => ReturnType<T> {
  return (...args: Parameters<T>): ReturnType<T> => {
    try {
      const start_time = Date.now();
      const result = fn(...args);
      const elapsed = Date.now() - start_time;
      logApiExecutionTime({ fn_name: fn.name, elapsed, args });
      return result;
    } catch (error) {
      const error_message = error instanceof Error ? error.message : String(error);
      console.error(`Error in ${fn.name}: ${error_message}`);
      return err(error_message) as ReturnType<T>;
    }
  };
}

/** Stands for the Inbox (tasks without a list) wherever a list id is expected, like the list filter. */
export const INBOX_ID = "inbox";

/** The icon for a list: a folder for a project, people for a shared list, else the plain list icon. */
export function listIcon(list: { completable?: boolean; scope_id?: string | null }): string {
  if (list.completable) return "folder";

  return list.scope_id ? "users" : "categories";
}

export function filterTasks(
  tasks: AL.MainPageTask[],
  search_text: string,
  selected_lists: Set<string>,
): AL.MainPageTask[] {
  const search = normalize(search_text) || "";
  return tasks.filter((task) => {
    const matches_search = normalize(task.name).includes(search) || search.length === 0;
    const matches_list = !selected_lists.size || selected_lists.has(task.list_id || INBOX_ID);
    return matches_search && matches_list;
  });
}

/**
 * Whether a task belongs on my home page: assigned to me, or for anyone in a list where I am an active member.
 * @param inactive_lists ids of the shared lists where I marked myself inactive
 */
export function isForMe(
  task: Pick<DB.Task, "assigned_firebase_uid" | "list_id">,
  my_uid: string | null,
  inactive_lists: Set<string>,
): boolean {
  if (task.assigned_firebase_uid) return task.assigned_firebase_uid === my_uid;

  return !task.list_id || !inactive_lists.has(task.list_id);
}

/**
 * Whether a task is applicable to do right now.
 * A task with a start date is applicable once that day has arrived, whatever its due date.
 * A task with only a due date is applicable from 2 days before it is due (overdue included).
 * A task without dates is never applicable.
 */
export function isDoNowTask(task: DB.Task, today: Date): boolean {
  const start_date = DateUtil.startOfDay(task.start_date);
  if (start_date) return start_date <= today;

  const due_date = DateUtil.endOfDay(task.due_date);
  if (!due_date) return false;

  const limit = DateUtil.endOfDay(DateUtil.add(today, { days: 2 }));
  return !!limit && due_date <= limit;
}

/**
 * Normalize a string by trimming whitespace and converting to lowercase.
 */
export function normalize(str: any): string {
  if (typeof str !== "string") {
    throw new TypeError("Input must be a string");
  }

  return str.trim().toLowerCase().replace(/\s+/g, "_");
}

export function deepEqual(obj1: any, obj2: any): boolean {
  if (obj1 === obj2) return true;

  if (obj1 == null || obj2 == null) {
    console.debug("One or both objects are null/undefined");
    return false;
  }

  if (typeof obj1 !== "object" || typeof obj2 !== "object") {
    return false;
  }

  const keys1 = Object.keys(obj1);
  const keys2 = Object.keys(obj2);

  if (keys1.length !== keys2.length) {
    console.debug("Different number of keys");
    return false;
  }

  for (const key of keys1) {
    if (!keys2.includes(key)) {
      console.debug(`Key missing in obj2: ${key}`);
      return false;
    }
    if (!deepEqual(obj1[key], obj2[key])) {
      console.debug(`Values differ for key: ${key}`);
      return false;
    }
  }

  return true;
}

export function getNextRepeatDates(task: Domain.Task): {
  is_repeat_task: boolean;
  start_date: string | null;
  due_date: string | null;
} {
  const interval = task?.repeat_interval || "";
  const is_repeat_task = !!interval && (!!task.start_date || !!task.due_date);

  if (!is_repeat_task) {
    return {
      is_repeat_task: false,
      start_date: task.start_date ?? null,
      due_date: task.due_date ?? null,
    };
  }

  const repeat_interval_number = task.repeat_interval_number ?? 1;
  const repeat_specific_days = task.repeat_specific_days ?? [];

  return {
    is_repeat_task: true,
    start_date: getNextDateValue(task.start_date, interval, repeat_interval_number, repeat_specific_days),
    due_date: getNextDateValue(task.due_date, interval, repeat_interval_number, repeat_specific_days),
  };
}

function getNextDateValue(
  value: string | null | undefined,
  interval: string,
  repeat_interval_number = 1,
  repeat_specific_days: number[] = [],
): string | null {
  if (!value) return null;

  const calcNextDay = REPEAT_INTERVALS[interval];
  if (!calcNextDay) return value;

  const has_time = value.includes(" ");
  const new_day = new Date(
    calcNextDay({
      date: new Date(value),
      num: repeat_interval_number,
      specific_days: repeat_specific_days,
    }),
  );

  return DateUtil.format(new_day, has_time ? "YYYY-MM-DD HH:mm" : "YYYY-MM-DD");
}

/**
 * The current path, with the root normalised to "/".
 *
 * At app open on iOS the webview is loaded from `capacitor://localhost`, and because `capacitor:`
 * is not a special scheme the URL parser leaves the path empty where `https://localhost` (Android)
 * normalises it to "/". SvelteKit's router papers over this - `get_url_path` falls back to "/" - so
 * the route matches and the page renders while every comparison against "/" quietly fails.
 */
export function pathOf(url: { pathname: string }): string {
  return url.pathname || "/";
}

export function capitalize(str: string): string {
  if (typeof str !== "string" || !str.length) {
    return str;
  }
  return str.charAt(0).toUpperCase() + str.slice(1);
}

/** The first letter of up to `maxLength` words, upper case; "?" when there is no text. */
export function getInitials(str?: string | null, maxLength = 2): string {
  if (typeof str !== "string" || !str.trim().length) {
    return "?";
  }

  const words = str.trim().split(/\s+/);
  const initials = words.map((word) => word.charAt(0).toUpperCase()).join("");
  return initials.slice(0, maxLength);
}

/** Most urgent first: by group, then important, then closest date. */
export function compareTasks(a: DB.Task, b: DB.Task): number {
  const group_a = getGroup(a);
  const group_b = getGroup(b);
  if (group_a !== group_b) return group_a - group_b;

  // Belangrike take eerste binne groep
  if (a.important !== b.important) return a.important ? -1 : 1;

  // No date: alphabetical
  if (group_a === 9) return a.name.localeCompare(b.name);

  // Daarna op datum
  const aDate = DateUtil.endOfDay(a.due_date) ?? DateUtil.startOfDay(a.start_date) ?? new Date(0);
  const bDate = DateUtil.endOfDay(b.due_date) ?? DateUtil.startOfDay(b.start_date) ?? new Date(0);

  return aDate.getTime() - bDate.getTime();
}

export function getGroup(task: DB.Task): number {
  const dueDate = DateUtil.endOfDay(task.due_date) ?? DateUtil.startOfDay(task.start_date);
  if (!dueDate) return 9; // geen datum

  const today = DateUtil.startOfDay(new Date());
  if (!today) return 9;

  const tomorrow = DateUtil.add(today, { days: 1 });
  const dayAfterTomorrow = DateUtil.add(today, { days: 2 });
  const in_three_days = DateUtil.add(today, { days: 3 });
  // Weke begin Maandag
  const nextWeek = DateUtil.add(today, { days: 7 - ((today.getDay() + 6) % 7) });
  const weekAfterNext = DateUtil.add(nextWeek, { days: 7 });
  const nextMonth = new Date(today.getFullYear(), today.getMonth() + 1, 1);
  const monthAfterNext = new Date(today.getFullYear(), today.getMonth() + 2, 1);
  if (!tomorrow || !dayAfterTomorrow || !in_three_days || !nextWeek || !weekAfterNext) {
    return 9;
  }

  if (dueDate < today) return 0; // past
  if (dueDate < tomorrow) return 1; // today
  if (dueDate < dayAfterTomorrow) return 2; // tomorrow
  if (dueDate < in_three_days) return 3; // day after tomorrow
  if (dueDate < nextWeek) return 4; // this week
  if (dueDate < weekAfterNext) return 5; // next week
  if (dueDate < nextMonth) return 6; // this month
  if (dueDate < monthAfterNext) return 7; // next month

  return 8; // later
}

/** URL-safe base64 without padding. */
export function toBase64Url(bytes: Uint8Array): string {
  return btoa(String.fromCharCode(...bytes))
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
}

export async function sha256Hex(text: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}
