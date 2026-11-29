import { Camera, type MediaResult, type TakePhotoOptions } from "@capacitor/camera";
import { Filesystem, Directory } from "@capacitor/filesystem";
import { Capacitor } from "@capacitor/core";
import { config } from "$lib/config";
import t from "$display/translate";
import * as env from "$env/static/public";
import firestore from "$services/firestore";
import DB from "$domain/db";
import { SyncQueue } from "$domain/sync/SyncQueue";
import { personalScope } from "$domain/sync/scopes";
import { context } from "$logic/context.svelte";

const PHOTO_URL = `https://africa-south1-${env.PUBLIC_FIREBASE_PROJECT_ID}.cloudfunctions.net/photoUrl`;
/** Photos this device knows are in the cloud, as "scope/photo_id", so a task pushed again doesn't upload them again. */
const UPLOADED_KEY = "doenit_uploaded_photos";

export const PHOTO_DIR = "doenit_photos";

const PHOTO_OPTIONS: TakePhotoOptions = {
  quality: 30,
  targetWidth: 1024,
  targetHeight: 1024,
  correctOrientation: true,

  encodingType: 0,
  webUseInput: true,
  saveToGallery: true,
  includeMetadata: true,
};

class PhotoService {
  /**
   * Ensure the photo directory exists
   */
  private async ensureDirectory(): AsyncResult {
    if (!config.photos_enabled) return { ok: false, error: "Photos are not enabled" };

    try {
      await Filesystem.mkdir({
        path: "doenit_photos",
        directory: Directory.Data,
        recursive: true,
      });

      return { ok: true };
    } catch (error: any) {
      const exists = error?.message?.includes("exist");
      if (!exists) {
        const message = error instanceof Error ? error.message : JSON.stringify(error);
        return { ok: false, error: message };
      }

      return { ok: true };
    }
  }

  async takePhoto(): AsyncResult<AL.TaskPhoto> {
    if (!config.photos_enabled) return { ok: false, error: "Photos are not enabled" };

    try {
      const photo = await Camera.takePhoto(PHOTO_OPTIONS);
      if (!photo?.webPath) return { ok: false, error: t("no_photo_data") };

      return await this.savePhoto(photo);
    } catch (error: any) {
      if (error?.message?.toLowerCase().includes("cancel")) {
        return {
          ok: false,
          error: t("user_cancelled"),
        };
      }

      return {
        ok: false,
        error: error?.message ?? "Unknown error",
      };
    }
  }

  async choosePhoto(): AsyncResult<AL.TaskPhoto> {
    if (!config.photos_enabled) return { ok: false, error: "Photos are not enabled" };

    try {
      const result = await Camera.chooseFromGallery({ ...PHOTO_OPTIONS, limit: 1 });
      const photo = result.results[0];
      if (!photo?.webPath) return { ok: false, error: t("no_photo_data") };

      return await this.savePhoto(photo);
    } catch (error: any) {
      if (error?.message?.toLowerCase().includes("cancel")) {
        return {
          ok: false,
          error: t("user_cancelled"),
        };
      }

      return {
        ok: false,
        error: error?.message ?? "Unknown error",
      };
    }
  }

  /**
   * Save photo to filesystem
   */
  private async savePhoto(photo: MediaResult): AsyncResult<AL.TaskPhoto> {
    if (!photo.thumbnail) return { ok: false, error: t("no_photo_data") };

    try {
      const dir = await this.ensureDirectory();
      if (!dir.ok) return dir;

      const ext = photo.metadata?.format ?? "jpeg";
      // Unique across devices: the same id is uploaded to the cloud for everyone in the list.
      const filename = `${crypto.randomUUID()}.${ext}`;

      await Filesystem.writeFile({
        path: `${PHOTO_DIR}/${filename}`,
        data: photo.thumbnail,
        directory: Directory.Data,
      });

      const file = await Filesystem.getUri({
        path: `${PHOTO_DIR}/${filename}`,
        directory: Directory.Data,
      });

      return {
        ok: true,
        value: {
          id: filename,
          filepath: file.uri,
          webview_path: Capacitor.convertFileSrc(file.uri),
        },
      };
    } catch (error) {
      return {
        ok: false,
        error: error instanceof Error ? error.message : JSON.stringify(error),
      };
    }
  }

  /**
   * Load a photo from filesystem. A photo that isn't on this device yet is downloaded first from the task's scope.
   * @param scope_id The task's scope_id (null: a personal task).
   */
  async loadPhoto(photo_id: string, scope_id: string | null = null): AsyncResult<AL.TaskPhoto> {
    if (!config.photos_enabled) return { ok: false, error: "Photos are not enabled" };

    try {
      const is_on_device = await this.exists(photo_id);
      if (!is_on_device) {
        const downloaded = await this.download(photo_id, scope_id);
        if (!downloaded.ok) return downloaded;
      }

      let filepath: string;
      let webview_path: string;

      if (Capacitor.isNativePlatform()) {
        const file_uri = await Filesystem.getUri({
          path: `doenit_photos/${photo_id}`,
          directory: Directory.Data,
        });
        filepath = file_uri.uri;
        webview_path = Capacitor.convertFileSrc(filepath);
      } else {
        const file = await Filesystem.readFile({
          path: `doenit_photos/${photo_id}`,
          directory: Directory.Data,
        });
        const ext = photo_id.split(".").pop() ?? "jpeg";
        filepath = `doenit_photos/${photo_id}`;
        webview_path = `data:image/${ext};base64,${file.data}`;
      }

      return { ok: true, value: { id: photo_id, filepath, webview_path } };
    } catch (error) {
      const message = error instanceof Error ? error.message : JSON.stringify(error);
      return { ok: false, error: message };
    }
  }

  /**
   * Load multiple photos
   */
  async loadPhotos(photo_ids: string[], scope_id: string | null = null): AsyncResult<AL.TaskPhoto[]> {
    if (!config.photos_enabled) return { ok: false, error: "Photos are not enabled" };

    const all_photos = await Promise.all(photo_ids.map((id) => this.loadPhoto(id, scope_id)));

    const photos: AL.TaskPhoto[] = [];
    for (let i = 0; i < all_photos.length; i++) {
      const photo = all_photos[i];
      if (photo.ok) photos.push(photo.value);
    }

    return { ok: true, value: photos };
  }
  /**
   * Delete a photo from filesystem
   */
  async deletePhoto(photo_id: string): AsyncResult {
    if (!config.photos_enabled) return { ok: false, error: "Photos are not enabled" };

    try {
      await Filesystem.deleteFile({
        path: `doenit_photos/${photo_id}`,
        directory: Directory.Data,
      });

      return { ok: true };
    } catch (error) {
      const message = error instanceof Error ? error.message : JSON.stringify(error);
      return { ok: false, error: message };
    }
  }

  /**
   * Delete multiple photos
   */
  async deletePhotos(photo_ids: string[]): AsyncResult {
    const results = await Promise.all(photo_ids.map((id) => this.deletePhoto(id)));
    const errors: string[] = [];
    for (const result of results) {
      if (!result.ok) {
        errors.push(result.error);
      }
    }

    if (errors.length) return { ok: false, error: errors.join(", ") };

    return { ok: true };
  }

  /**
   * Cleanup orphaned photos (photos not referenced by any task)
   * Should be called periodically
   */
  async cleanupOrphanedPhotos(photo_ids: string[]): AsyncResult {
    if (!config.photos_enabled) return { ok: false, error: "Photos are not enabled" };

    try {
      const all_photo_ids = await this.getAllPhotoIds();
      const active = new Set(photo_ids);
      const orphaned_ids = all_photo_ids.filter((id) => !active.has(id));
      if (orphaned_ids.length) {
        const result = await this.deletePhotos(orphaned_ids);
        if (!result.ok) {
          const message = result.error || "Unknown error";
          return { ok: false, error: message };
        }
      }

      return { ok: true };
    } catch (error) {
      const message = error instanceof Error ? error.message : JSON.stringify(error);
      return { ok: false, error: message };
    }
  }

  // Cloud: a photo is uploaded only when its task syncs (a shared list, or a personal task with Sync on). The photoUrl
  // function checks membership and hands out a short signed URL; storage.rules deny everything else.

  /** The scope a task's photos sync in, or null when the task stays on this device. */
  syncScope(task_scope_id: string | null | undefined, active_scopes = context.active_scopes): string | null {
    if (task_scope_id) return task_scope_id;

    const uid = context.user?.firebase_uid;
    if (!uid) return null;

    const personal = personalScope(uid);
    return active_scopes.includes(personal) ? personal : null;
  }

  /** Called when a task is pushed to `scope_id`: its photos follow it there, once. */
  async queueUploads(photo_ids: string[] | undefined, scope_id: string): Promise<void> {
    if (!config.photos_enabled || !photo_ids?.length) return;

    const uploaded = this.uploaded();
    const missing = photo_ids.filter((id) => !uploaded.has(`${scope_id}/${id}`));
    if (!missing.length) return;

    await SyncQueue.enqueueMany(
      missing.map((entity_id) => ({ table_name: "photo", entity_id, scope_id, op: "upsert" as const })),
    );
  }

  /** Once per start: photos of syncing tasks that are only on this device (e.g. taken before this update). */
  async queueAllUploads(active_scopes: string[]): Promise<void> {
    if (!config.photos_enabled) return;

    const tasks = await DB.task.findMany({ selector: { soft_deleted: { $ne: true } } });
    if (!tasks.ok) return;

    for (const task of tasks.value) {
      // Personal tasks only if they are the user's own (a signed-out device may hold someone else's).
      if (!task.scope_id && task.owner_id !== context.user?.id) continue;
      const scope_id = this.syncScope(task.scope_id, active_scopes);
      if (scope_id) await this.queueUploads(task.photo_ids, scope_id);
    }
  }

  /** Uploads one photo (a "photo" item in the sync queue). A photo that is no longer on this device is skipped. */
  async upload(photo_id: string, scope_id: string): AsyncResult {
    const is_on_device = await this.exists(photo_id);
    if (!is_on_device) {
      return { ok: true };
    }

    const file = await Filesystem.readFile({ path: `${PHOTO_DIR}/${photo_id}`, directory: Directory.Data });
    const signed = await this.signedUrl("upload", scope_id, photo_id);
    if (!signed.ok) return signed;

    const body = base64ToBytes(file.data as string);
    const response = await fetch(signed.value.url, { method: "PUT", headers: signed.value.headers, body });
    if (!response.ok) return { ok: false, error: `Upload failed: HTTP ${response.status}` };

    this.markUploaded(scope_id, photo_id);
    return { ok: true };
  }

  private async download(photo_id: string, task_scope_id: string | null): AsyncResult {
    const scope_id = this.syncScope(task_scope_id);
    if (!scope_id) return { ok: false, error: t("photo_not_found") };

    const signed = await this.signedUrl("download", scope_id, photo_id);
    if (!signed.ok) return signed;

    const response = await fetch(signed.value.url);
    if (!response.ok) return { ok: false, error: `Download failed: HTTP ${response.status}` };

    const dir = await this.ensureDirectory();
    if (!dir.ok) return dir;
    await Filesystem.writeFile({
      path: `${PHOTO_DIR}/${photo_id}`,
      data: bytesToBase64(new Uint8Array(await response.arrayBuffer())),
      directory: Directory.Data,
    });

    // It is in the cloud already: never upload it from here.
    this.markUploaded(scope_id, photo_id);
    return { ok: true };
  }

  private async signedUrl(
    op: "upload" | "download",
    scope_id: string,
    photo_id: string,
  ): AsyncResult<{ url: string; headers: Record<string, string> }> {
    const token = await firestore.getAuth().currentUser?.getIdToken();
    if (!token) return { ok: false, error: t("sign_in_to_share") };

    const response = await fetch(PHOTO_URL, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify({ op, scope_id, photo_id }),
    });
    return response.json().catch(() => ({ ok: false, error: `HTTP ${response.status}` }));
  }

  private async exists(photo_id: string): Promise<boolean> {
    try {
      await Filesystem.stat({ path: `${PHOTO_DIR}/${photo_id}`, directory: Directory.Data });
      return true;
    } catch {
      return false;
    }
  }

  private uploaded(): Set<string> {
    try {
      return new Set(JSON.parse(localStorage.getItem(UPLOADED_KEY) ?? "[]"));
    } catch {
      return new Set();
    }
  }

  private markUploaded(scope_id: string, photo_id: string) {
    const uploaded = this.uploaded();
    uploaded.add(`${scope_id}/${photo_id}`);
    localStorage.setItem(UPLOADED_KEY, JSON.stringify([...uploaded]));
  }

  /** After a scope's local data is purged: forget what was uploaded there, and delete photos no task points at now. */
  async forgetScope(scope_id: string): Promise<void> {
    const uploaded = [...this.uploaded()].filter((key) => !key.startsWith(`${scope_id}/`));
    localStorage.setItem(UPLOADED_KEY, JSON.stringify(uploaded));

    if (!config.photos_enabled) return;

    const tasks = await DB.task.findMany({ selector: { soft_deleted: { $ne: true } } });
    if (tasks.ok) {
      const photo_ids = tasks.value.flatMap((task) => task.photo_ids ?? []);
      await this.cleanupOrphanedPhotos(photo_ids);
    }
  }

  /**
   * Get all photo files in the directory
   */
  private async getAllPhotoIds(): Promise<string[]> {
    try {
      const result = await Filesystem.readdir({
        path: "doenit_photos",
        directory: Directory.Data,
      });
      return result.files.map((f) => f.name);
    } catch (error) {
      return [];
    }
  }
}

const photos = new PhotoService();
export default photos;

/** Photos taken while a task is being edited; the ones the task doesn't keep are deleted on save or cancel. */
class TempMediaManager {
  private tempFiles = new Set<string>();

  async registerTemp(file_id: string) {
    this.tempFiles.add(file_id);
  }

  async commit(used_file_ids: string[] = []) {
    const unused_files = Array.from(this.tempFiles).filter((id) => !used_file_ids.includes(id));
    photos.deletePhotos(unused_files);

    this.tempFiles.clear();
  }

  async discardAll() {
    photos.deletePhotos(Array.from(this.tempFiles));

    this.tempFiles.clear();
  }
}

export const tempMediaManager = new TempMediaManager();

function base64ToBytes(base64: string): Uint8Array<ArrayBuffer> {
  const binary = atob(base64.replace(/^data:[^,]*,/, ""));
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = "";
  for (let i = 0; i < bytes.length; i += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  }
  return btoa(binary);
}
