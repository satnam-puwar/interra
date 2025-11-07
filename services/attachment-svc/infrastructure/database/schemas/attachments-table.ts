import type { Generated } from 'kysely';
import type { EntityTable } from './entity-table';

export interface AttachmentsTable extends EntityTable {
  tenantId: string;
  storageUri: string;
  fileName: string;
  fileDescription: string | null;
  fileSize: number;
  fileHash: string;
  contentType: string;
  version: Generated<number>;
}
