import type { Generated } from 'kysely';
import type { EntityTable } from './base-entity-table';

export interface UserMfaTable extends EntityTable {
  userId: string; // FK -> users.id
  mfaType: string; // e.g. 'phone', 'email', 'authenticator', 'fusionauth'
  mfaValue: string | null; // optional: phone number, email, TOTP secret, etc.
  isEnabled: Generated<boolean>;
}
