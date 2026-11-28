import { type Result } from "../shared/result";
import { emailsOf } from "./assignee";
import { type Access, itemsOf } from "./store";
import { type PublicTask, type StoredTask, toPublicTask } from "./task-fields";

/** GET /v1/tasks: open tasks in every list the owner can reach, or all of them with include_completed. */
export async function listTasks(access: Access, include_completed: boolean): Promise<Result<PublicTask[]>> {
  const scopes = [access.personal_scope, ...access.shared_scopes];

  const per_scope = await Promise.all(
    scopes.map(async (scope_id) => {
      let query = itemsOf(scope_id).where("collection", "==", "task");
      if (!include_completed) query = query.where("archived", "==", false);

      const snap = await query.get();
      return snap.docs.map((doc) => doc.data() as StoredTask).filter((task) => !task.soft_deleted && task.name);
    }),
  );

  const tasks = per_scope.flat();
  const emails = await emailsOf(tasks.map((task) => task.assigned_firebase_uid));
  return { ok: true, value: tasks.map((task) => toPublicTask(task, emails.get(task.assigned_firebase_uid ?? "") ?? null)) };
}
