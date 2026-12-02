import type { RxJsonSchema } from "rxdb";

export const member: RxJsonSchema<DB.Member> = {
  primaryKey: "id",
  required: [],
  type: "object",
  version: 1,
  title: "member",
  description: "Join table linking groups and contacts",
  properties: {
    id: { type: "string", maxLength: 50 },
    created_at: { type: "string" },
    updated_at: { type: "string" },
    soft_deleted: { type: "boolean" },

    version: { type: "number" },
    device_id: {
      type: "string",
      description: " The device_id is for conflict resolution. device_id > device_id; Final tie-breaker",
    },

    owner_id: { type: "string" },
    scope_id: { type: ["string", "null"] },

    // firebase_uid of the user. Can only add contacts who are "accepted" contacts -> thus have a firebase_uid.
    firebase_uid: { type: "string" },

    role: { type: "string", enum: ["admin", "member"] },

    // Only the member self sets it: their home page then skips the list's tasks for anyone.
    inactive: { type: "boolean" },
  },
};
