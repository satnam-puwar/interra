import type { EntityTable } from './entity-table';

export interface StationTable extends EntityTable {
  tenantId: string;
  title: string;
  version: number;
  description: string | null;
  identifier: string | null;
  active: boolean;
  status: 'Operational' | 'Under Construction' | 'Out of Service';
  startDate: string | null;
  endDate: string | null;
  agencyId: string;
  address1: string | null;
  address2: string | null;
  city: string | null;
  state: string | null;
  postalCode: string | null;
  county: string | null;
  country: string | null;
  staffingLevel: number | null;
  geom: object | null;
}
