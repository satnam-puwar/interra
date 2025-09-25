import type { Generated } from 'kysely';
import type { MappingTable } from './base-mapping-table';

export interface IncidentRadioChannelsTable extends MappingTable {
  id: Generated<string>;
  tenantId: string;
  incidentId: string;
  radioChannelId: string;
  active: Generated<boolean>;
  deleted: Generated<boolean>;
  isPublic: Generated<boolean>;
}
