import type { Generated } from 'kysely';

export interface IncidentRadioChannelsTable {
  id: Generated<string>;
  tenantId: string;
  incidentId: string;
  radioChannelId: string;
  active: Generated<boolean | null>;
  deleted: Generated<boolean | null>;
  isPublic: Generated<boolean | null>;
  createdAt: Generated<Date>;
  createdBy: string;
  updatedAt: Generated<Date>;
  updatedBy: string;
}
