import type { Generated } from "kysely";

// NotificationsTable: Represents the schema for the "notifications" table in the database.
export interface NotificationsTable {
  id: string; // uuid [pk]
  userId: string; // uuid [ref: > public_users.id, not null]
  title: string | null; // text - notification title
  body: string | null; // text - notification body
  method: string; // text [note: 'email, sms, push']
  isRead: Generated<boolean>; // boolean [default: false]
  readAt: Date | null; // timestamp when read
  sentAt: Generated<Date>; // timestamp [default: now()]
  deviceId: string | null; // text - device reference if push
  email: string | null; // text - recipient email (if email method)
  phoneNumber: number | null; // number - recipient phone (if sms method)
}
