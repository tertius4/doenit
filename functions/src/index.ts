import * as functions from "firebase-functions";
import { onDocumentCreated } from "firebase-functions/v2/firestore";
import { onRequest } from "firebase-functions/v2/https";
import { onSchedule } from "firebase-functions/v2/scheduler";
import { defineSecret } from "firebase-functions/params";
import { handleDeleteAccount } from "./account/delete-account";
import { handleApi } from "./api";
import { handleSendEmailInvite } from "./invites/send-email-invite";
import { handleSendPush } from "./notifications/send-push";
import { handleCancelSubscription } from "./subscriptions/cancel-subscription";
import { handleVerifySubscription } from "./subscriptions/verify-subscription";
import { handlePhotoUrl } from "./photos/url";
import { cleanupPhotos } from "./photos/cleanup";

/** Public API: list, create, change and delete tasks with a personal API key. See docs/API.md. */
export const api = onRequest(
  // invoker "public": callers authenticate with their API key, not Google IAM.
  { region: "africa-south1", memory: "256MiB", maxInstances: 2, timeoutSeconds: 10, cors: true, invoker: "public" },
  handleApi,
);

/** Deletes the caller's account and cloud data. The caller is authenticated by their Firebase ID token. */
export const deleteAccount = onRequest(
  { region: "africa-south1", memory: "256MiB", maxInstances: 1, timeoutSeconds: 30, cors: true, invoker: "public" },
  handleDeleteAccount,
);

const RESEND_API_KEY = defineSecret("RESEND_API_KEY");

/** E-mails an invite to someone who is not on Doenit yet. The caller is authenticated by their Firebase ID token. */
export const sendEmailInvite = onRequest(
  {
    region: "africa-south1",
    memory: "256MiB",
    maxInstances: 1,
    timeoutSeconds: 15,
    cors: true,
    invoker: "public",
    secrets: [RESEND_API_KEY],
  },
  (req, res) => handleSendEmailInvite(req, res, RESEND_API_KEY.value()),
);

/** Delivers a push for every new inbox notification (users/{uid}/notifications/{id}). */
export const sendPushOnNotification = onDocumentCreated(
  { document: "users/{uid}/notifications/{notification_id}", database: "doenitdb", region: "africa-south1" },
  handleSendPush,
);

/** A signed URL to upload or download one task photo, after checking the caller's membership of its scope. */
export const photoUrl = onRequest(
  { region: "africa-south1", memory: "256MiB", maxInstances: 5, timeoutSeconds: 10, cors: true, invoker: "public" },
  handlePhotoUrl,
);

/** Deletes photos no live task points at any more (older than 7 days). */
export const cleanupPhotosWeekly = onSchedule(
  {
    schedule: "every sunday 03:00",
    timeZone: "Africa/Johannesburg",
    region: "africa-south1",
    memory: "512MiB",
    timeoutSeconds: 540,
  },
  cleanupPhotos,
);

// Kept in their original region (us-central1); moving a deployed function requires deleting it first.
export const cancelSubscription = functions.https.onRequest(handleCancelSubscription);
export const verifySubscription = functions.https.onRequest(handleVerifySubscription);
