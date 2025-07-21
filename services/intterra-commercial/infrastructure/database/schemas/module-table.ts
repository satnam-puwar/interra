import type { Generated } from 'kysely';
import type { EntityTable } from './entity-table';

export interface ModuleTable extends EntityTable {
  moduleId: Generated<string>;
  moduleName: string;
  description: string | null;
  version: Generated<string>;
  isCoreModule: Generated<boolean>;
  active: Generated<boolean>;
}