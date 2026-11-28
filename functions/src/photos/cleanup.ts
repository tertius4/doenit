import * as functions from "firebase-functions";
import { getStorage } from "firebase-admin/storage";
import { app, getDb } from "../shared/firebase";
import { orphanedPhotos, photoPath } from "./access";

/**
 * Weekly: deletes photos that no live task points at any more. A task is never removed from Firestore (it gets a
 * tombstone), and a move to another scope copies its photo_ids, so this compares instead of reacting to deletes.
 */
export async function cleanupPhotos(): Promise<void> {
  // Scope by scope, so no collection group index is needed. listDocuments also finds scopes without a parent doc.
  const scopes = await getDb().collection("scopes").listDocuments();
  const live = new Set<string>();
  for (const scope of scopes) {
    const tasks = await scope.collection("items").where("collection", "==", "task").get();
    for (const doc of tasks.docs) {
      const task = doc.data();
      if (task.soft_deleted) continue;
      for (const photo_id of task.photo_ids ?? []) live.add(photoPath(scope.id, photo_id));
    }
  }

  const [files] = await getStorage(app).bucket().getFiles({ prefix: "photos/" });
  const orphaned = orphanedPhotos(
    files.map((file) => ({ path: file.name, created_at: String(file.metadata.timeCreated ?? "") })),
    live,
    new Date(),
  );

  for (const path of orphaned) {
    await getStorage(app).bucket().file(path).delete({ ignoreNotFound: true });
  }

  functions.logger.info(`cleanupPhotos: ${orphaned.length} of ${files.length} photos deleted`);
}
