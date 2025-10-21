import type { Generated } from 'kysely';

export interface AttachmentLinksTable {
  id: Generated<string>;
  tenantId: string;
  attachmentId: string;
  entityType: string;
  entityId: string;
  metadata: string | null; // Stored as JSON string in database
  createdAt: Generated<Date>;
  createdBy: string;
  modifiedAt: Generated<Date>;
  modifiedBy: string;
  version: Generated<number>;
  deleted: Generated<boolean>;
}
