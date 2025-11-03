import type { Generated } from 'kysely';
import type { EntityTable } from './entity-table';

export interface AttachmentLinksTable extends EntityTable {
  tenantId: string;
  attachmentId: string;
  entityType: string;
  entityId: string;
  metadata: string | null; // Stored as JSON string in database
  version: Generated<number>;
}
