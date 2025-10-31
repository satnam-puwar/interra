import type { EntityTable } from './base-entity-table';

export interface RegionTable extends EntityTable {
  tenantId: string;
  version: number;
  active: boolean;
  title: string;
  description: string | null;
  identifier: string | null;
  status: string;
  startDate: Date;
  endDate: Date;
  agencyId: string;
  address1: string | null;
  address2: string | null;
  city: string | null;
  state: string | null;
  postalCode: string | null;
  county: string | null;
  country: string | null;
  staffing_level: number;
  geom: unknown[] | null;
  deleted: boolean;
}