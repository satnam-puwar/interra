import type { Generated } from 'kysely';

export interface IncidentRadioChannelsTable {
  id: Generated<string>;
  tenantId: string;
  incidentId: string;
  radioChannelId: string;
  active: Generated<boolean>;
  deleted: Generated<boolean>;
  isPublic: Generated<boolean>;
  createdAt: Generated<Date>;
  createdBy: string;
  updatedAt: Generated<Date>;
  updatedBy: string;
}
