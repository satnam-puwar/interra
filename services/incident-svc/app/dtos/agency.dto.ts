import type { AgencyListResponse } from '@domain/interfaces';

export interface SerializeAgencyListResponse {
  agencies: {
    id: string;
    name: string;
    description: string | null;
  }[];
}

export function serializeAgencyListResponseDTO(
  response: AgencyListResponse,
): SerializeAgencyListResponse {
  return {
    agencies: response.agencies.map(agency => ({
      id: agency.id.attributes.value,
      name: agency.name,
      description: agency.description,
    })),
  };
}
