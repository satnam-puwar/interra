import type { Generated } from 'kysely';

export interface AttachmentLinksTable {
  id: Generated<string>;
  tenantId: string;
  attachmentId: string;
  entityType: string;
  entityId: string;
  metadata: Record<string, unknown> | null;
  createdAt: Generated<Date>;
  createdBy: string;
  modifiedAt: Generated<Date>;
  modifiedBy: string;
  version: Generated<number>;
  deleted: Generated<boolean>;
}
