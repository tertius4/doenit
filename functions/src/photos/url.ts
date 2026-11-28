import * as functions from "firebase-functions";
import type { Request, Response } from "firebase-functions/v2/https";
import { getStorage } from "firebase-admin/storage";
import { app, getDb, verifyToken } from "../shared/firebase";
import { type Result, sendResult } from "../shared/result";
import { MAX_PHOTO_BYTES, canAccessScope, isValidPhotoId, isValidScopeId, photoPath } from "./access";

/** Long enough for a slow upload to start, short enough that a leaked URL is useless soon. */
const URL_MINUTES = 5;

/**
 * POST { op: "upload" | "download", scope_id, photo_id }: a signed URL for one photo. Storage rules can't read the
 * named database (doenitdb), so this function checks the caller's membership instead, and storage.rules deny the
 * app everything else.
 */
export async function handlePhotoUrl(req: Request, res: Response): Promise<void> {
  sendResult(res, await photoUrl(req));
}

async function photoUrl(req: Request): Promise<Result<{ url: string; headers: Record<string, string> }>> {
  try {
    if (req.method !== "POST") return { ok: false, error: "Method not allowed, use POST", status_code: 405 };
    const authorization = req.headers.authorization;
    if (!authorization?.startsWith("Bearer ")) return { ok: false, error: "Unauthorized", status_code: 401 };

    const token = await verifyToken(authorization.slice("Bearer ".length));
    if (!token.success) return { ok: false, error: token.error_message, status_code: 401 };
    const uid = token.data.uid;

    const { op, scope_id, photo_id } = req.body ?? {};
    if (op !== "upload" && op !== "download") return { ok: false, error: "op must be upload or download", status_code: 400 };
    if (!isValidScopeId(scope_id) || !isValidPhotoId(photo_id)) {
      return { ok: false, error: "Invalid scope_id or photo_id", status_code: 400 };
    }

    const memberships = await getDb().doc(`users/${uid}/meta/memberships`).get();
    const member_scopes: string[] = memberships.get("scopes") ?? [];
    if (!canAccessScope(uid, scope_id, member_scopes)) return { ok: false, error: "Forbidden", status_code: 403 };

    const file = getStorage(app).bucket().file(photoPath(scope_id, photo_id));
    const expires = Date.now() + URL_MINUTES * 60 * 1000;

    if (op === "download") {
      const [exists] = await file.exists();
      if (!exists) return { ok: false, error: "Not found", status_code: 404 };
      const [url] = await file.getSignedUrl({ version: "v4", action: "read", expires });
      return { ok: true, value: { url, headers: {} } };
    }

    // The upload must be a JPEG of at most 2 MB: both are part of the signature.
    const headers = { "Content-Type": "image/jpeg", "x-goog-content-length-range": `0,${MAX_PHOTO_BYTES}` };
    const [url] = await file.getSignedUrl({
      version: "v4",
      action: "write",
      expires,
      contentType: "image/jpeg",
      extensionHeaders: { "x-goog-content-length-range": `0,${MAX_PHOTO_BYTES}` },
    });
    return { ok: true, value: { url, headers } };
  } catch (error) {
    functions.logger.error("photoUrl failed", error);
    return { ok: false, error: "Internal error", status_code: 500 };
  }
}
