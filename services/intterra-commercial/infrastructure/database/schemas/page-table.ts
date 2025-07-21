import type { Generated } from 'kysely';
import type { PageTypeEnum } from './types';
import type { EntityTable } from './entity-table';

export interface PageTable extends EntityTable {
  pageId: Generated<string>;
  workspaceId: string;
  name: string;
  description: string | null;
  pageType: PageTypeEnum;
  contentConfiguration: Generated<Record<string, any>>;
  visualizationConfig: Generated<Record<string, any>>;
  displayOrder: Generated<number>;
  createdBy: string;
  active: Generated<boolean>;
  pageSettings: Generated<Record<string, any>>;
}