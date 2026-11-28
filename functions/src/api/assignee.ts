import { randomUUID } from "crypto";
import { type Result } from "../shared/result";
import { getDb } from "../shared/firebase";
import { type Access, itemsOf } from "./store";
import { type StoredTask } from "./task-fields";

/** The uid of the person with this e-mail, if they are a member of the shared list `scope_id`. Null clears. */
export async function resolveAssignee(
  access: Access,
  scope_id: string,
  email: string | null,
): Promise<Result<string | null>> {
  if (!email) return { ok: true, value: null };
  if (scope_id === access.personal_scope) {
    return { ok: false, error: "Only tasks in a shared list can be assigned", status_code: 400 };
  }

  const profiles = await getDb().collection("user_profiles").where("email_address", "==", email).limit(1).get();
  const uid = profiles.docs[0]?.id;
  const members = uid ? await itemsOf(scope_id).where("collection", "==", "member").where("firebase_uid", "==", uid).get() : null;
  if (!uid || !members?.docs.some((doc) => !doc.get("soft_deleted"))) {
    return { ok: false, error: "assignee is not a member of this list", status_code: 400 };
  }
  return { ok: true, value: uid };
}

/** The e-mail of each uid (missing profiles are left out), with one batched read. */
export async function emailsOf(uids: (string | null | undefined)[]): Promise<Map<string, string>> {
  const unique = [...new Set(uids.filter((uid): uid is string => !!uid))];
  const emails = new Map<string, string>();
  if (!unique.length) return emails;

  const db = getDb();
  const snaps = await db.getAll(...unique.map((uid) => db.doc(`user_profiles/${uid}`)));
  for (const snap of snaps) {
    const email = snap.get("email_address");
    if (email) emails.set(snap.id, email);
  }
  return emails;
}

/** Same notification as the app's NotificationService.createTaskAssigned; the existing push trigger delivers it. */
export async function notifyAssigned(uid: string, task: StoredTask): Promise<void> {
  const now = new Date().toISOString();
  const id = randomUUID();
  await getDb()
    .doc(`users/${uid}/notifications/${id}`)
    .set({
      id,
      user_id: uid,
      type: "task_assigned",
      title: "New task assigned",
      body: `Task "${task.name}" was assigned to you.`,
      read_at: null,
      data: { task_id: task.id, task_name: task.name, ...(task.scope_id ? { group_id: task.scope_id } : {}) },
      created_at: now,
      updated_at: now,
    });
}
