import type { Generated } from 'kysely';

export interface AttachmentsTable {
  id: Generated<string>;
  tenantId: string;
  storageUri: string;
  fileName: string;
  fileDescription: string | null;
  fileSize: number;
  fileHash: string;
  contentType: string;
  createdAt: Generated<Date>;
  createdBy: string;
  modifiedAt: Generated<Date>;
  modifiedBy: string;
  version: Generated<number>;
  deleted: Generated<boolean>;
}
