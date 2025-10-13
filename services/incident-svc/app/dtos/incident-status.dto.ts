import type { IncidentStatusListResponse } from '@domain/interfaces';

export interface SerializeIncidentStatusListResponse {
  incidentStatuses: {
    id: string;
    value: string;
  }[];
}

export function serializeIncidentStatusListResponseDTO(
  response: IncidentStatusListResponse,
): SerializeIncidentStatusListResponse {
  return {
    incidentStatuses: response.incidentStatuses.map(incidentStatus => ({
      id: incidentStatus.id.attributes.value,
      value: incidentStatus.value,
    })),
  };
}
