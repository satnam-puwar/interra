import type { Generated } from 'kysely';
import type { EntityTable } from './entity-table';

export interface AttachmentLinksTable extends EntityTable {
  tenantId: string;
  attachmentId: string;
  entityType: string;
  entityId: string;
  // Stored as JSON string in database
  metadata: string | null;
  version: Generated<number>;
}
