// @ts-nocheck
// Fase 4: who may upload or see a task's photo, and which cloud photos are orphans (functions/src/photos/access.ts).
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  canAccessScope,
  isValidPhotoId,
  isValidScopeId,
  orphanedPhotos,
  parsePhotoPath,
  photoPath,
} from "../functions/src/photos/access.ts";

test("a member of a shared list may reach its photos", () => {
  assert.equal(canAccessScope("u1", "list_abc", ["list_abc", "list_xyz"]), true);
});

test("someone who is not (or no longer) a member may not", () => {
  assert.equal(canAccessScope("u2", "list_abc", ["list_xyz"]), false);
  // Removed from the list: memberships no longer hold the scope.
  assert.equal(canAccessScope("u3", "list_abc", []), false);
});

test("a personal scope is its owner's only, whatever memberships say", () => {
  assert.equal(canAccessScope("u1", "personal_u1", []), true);
  assert.equal(canAccessScope("u2", "personal_u1", ["personal_u1"]), false);
});

test("photo and scope ids are checked", () => {
  assert.equal(isValidPhotoId("3f2b1c9e-1a2b-4c3d-8e9f-0123456789ab.jpeg"), true);
  assert.equal(isValidPhotoId("1700000000000.jpg"), true);
  assert.equal(isValidPhotoId("../x.jpeg"), false);
  assert.equal(isValidPhotoId("a.png"), false);
  assert.equal(isValidPhotoId(42), false);
  assert.equal(isValidScopeId("personal_u1"), true);
  assert.equal(isValidScopeId("a/b"), false);
  assert.equal(isValidScopeId(""), false);
});

test("paths round-trip and anything else is ignored", () => {
  const path = photoPath("list_abc", "1700000000000.jpeg");
  assert.equal(path, "photos/list_abc/1700000000000.jpeg");
  assert.deepEqual(parsePhotoPath(path), { scope_id: "list_abc", photo_id: "1700000000000.jpeg" });
  assert.equal(parsePhotoPath("photos/list_abc/sub/1.jpeg"), null);
  assert.equal(parsePhotoPath("other/list_abc/1.jpeg"), null);
  assert.equal(parsePhotoPath("photos/list_abc/notes.txt"), null);
});

test("only old photos that no live task points at are orphans", () => {
  const now = new Date("2026-11-22T00:00:00Z");
  const old = "2026-11-01T00:00:00Z";
  const recent = "2026-11-20T00:00:00Z";
  const files = [
    { path: "photos/list_a/1.jpeg", created_at: old }, // live
    { path: "photos/list_a/2.jpeg", created_at: old }, // orphan
    { path: "photos/list_a/3.jpeg", created_at: recent }, // too new: its task may still be on the way
    { path: "photos/list_b/1.jpeg", created_at: old }, // same id, other scope: orphan
    { path: "readme.txt", created_at: old }, // not a photo
  ];
  const live = new Set(["photos/list_a/1.jpeg"]);
  assert.deepEqual(orphanedPhotos(files, live, now), ["photos/list_a/2.jpeg", "photos/list_b/1.jpeg"]);
});
