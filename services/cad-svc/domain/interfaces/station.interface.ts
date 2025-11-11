export type StationPayload = {
  id?: string;
  name: string;
  description?: string | null;
  identifier: string;
  agencyId: string;
  version: number;
  address1?: string | null;
  address2?: string | null;
  city?: string | null;
  state?: string | null;
  postalCode?: string | null;
  country?: string | null;
  jurisdictionLevel1Id?: string | null;
  jurisdictionLevel2Id?: string | null;
  jurisdictionLevel3Id?: string | null;
  jurisdictionLevel4Id?: string | null;
  status?: string | null;
  startDate?: Date | null;
  endDate?: Date | null;
  latitude?: number | null;
  longitude?: number | null;
};

export type StationStatus = 'Operational' | 'Under Maintenance' | 'Closed';
