import type { Agency } from '@domain/entities';

export interface AgencyDTO {
  id: string;
  createdAt: string;
  updatedAt: string;
  createdBy: string;
  updatedBy: string;
  attributes: {
    tenantId: string;
    name: string;
    description?: string | undefined;
  };
}

export interface SerializeAgencyListResponse {
  agencies: AgencyDTO[];
}

export function transformAgencyToDTO(agency: Agency): AgencyDTO {
  return {
    id: agency.id.attributes.value,
    createdAt: agency.createdAt.toISOString(),
    updatedAt: agency.updatedAt.toISOString(),
    createdBy: agency.createdBy.attributes.value,
    updatedBy: agency.updatedBy.attributes.value,
    attributes: {
      tenantId: agency.attributes.tenantId.attributes.value,
      name: agency.attributes.name,
      description: agency.attributes.description,
    },
  };
}
