import type { IncidentTypeListResponse } from '@domain/interfaces';

export interface SerializeIncidentTypeListResponse {
  incidentTypes: {
    id: string;
    value: string;
    description: string | null;
  }[];
}

export function serializeIncidentTypeListResponseDTO(
  response: IncidentTypeListResponse,
): SerializeIncidentTypeListResponse {
  return {
    incidentTypes: response.incidentTypes.map(incidentType => ({
      id: incidentType.id.attributes.value,
      value: incidentType.value,
      description: incidentType.description,
    })),
  };
}
