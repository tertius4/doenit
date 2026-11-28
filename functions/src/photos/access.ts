/**
 * Who may upload or see a task's photo. Pure, so tests/photos.test.js can run it. The same rule as canAccessScope in
 * firestore.rules: a personal scope belongs to its user only (membership never grants it), and a shared scope to
 * whoever has it in their meta/memberships.
 */

/** Photo ids are file names the app makes: "<uuid>.jpeg" now, "<millis>.jpeg" for older photos. */
const PHOTO_ID = /^[A-Za-z0-9-]{1,64}\.(jpe?g)$/;
const SCOPE_ID = /^[A-Za-z0-9_-]{1,128}$/;

/** Same limit as the app: photos are small JPEGs (1024 px, quality 30). */
export const MAX_PHOTO_BYTES = 2 * 1024 * 1024;

export function isValidPhotoId(photo_id: unknown): photo_id is string {
  return typeof photo_id === "string" && PHOTO_ID.test(photo_id);
}

export function isValidScopeId(scope_id: unknown): scope_id is string {
  return typeof scope_id === "string" && SCOPE_ID.test(scope_id);
}

export function canAccessScope(uid: string, scope_id: string, member_scopes: string[]): boolean {
  if (scope_id.startsWith("personal_")) return scope_id === `personal_${uid}`;
  return member_scopes.includes(scope_id);
}

/** Where a photo lives in Storage: one folder per scope, so a member only ever reaches their own lists' photos. */
export function photoPath(scope_id: string, photo_id: string): string {
  return `photos/${scope_id}/${photo_id}`;
}

/** The scope and photo id of a Storage path, or null for anything that is not a photo. */
export function parsePhotoPath(path: string): { scope_id: string; photo_id: string } | null {
  const [root, scope_id, photo_id, ...rest] = path.split("/");
  if (root !== "photos" || rest.length || !isValidScopeId(scope_id) || !isValidPhotoId(photo_id)) return null;
  return { scope_id, photo_id };
}

/** Storage files that no live task points at any more and are old enough to be sure (an upload can beat its task). */
export function orphanedPhotos(
  files: { path: string; created_at: string }[],
  live: Set<string>,
  now: Date,
  min_age_days = 7,
): string[] {
  const cutoff = now.getTime() - min_age_days * 24 * 60 * 60 * 1000;
  return files
    .filter((file) => {
      const parsed = parsePhotoPath(file.path);
      if (!parsed) return false;
      return !live.has(photoPath(parsed.scope_id, parsed.photo_id)) && Date.parse(file.created_at) < cutoff;
    })
    .map((file) => file.path);
}
