import type { Generated } from "kysely";
import type { EntityTable } from "./base-entity-table";

export interface GroupsTable extends EntityTable {
  name : string;
  description: string | null;
  tenantId: string;
  isActive: Generated<boolean>;
}