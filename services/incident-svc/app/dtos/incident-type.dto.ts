import type { IncidentType } from '@domain/entities';

export interface IncidentTypeDTO {
  id: string;
  createdAt: string;
  updatedAt: string;
  createdBy: string;
  updatedBy: string;
  attributes: {
    tenantId: string;
    value: string;
    description?: string | undefined;
    active: boolean;
  };
}

export function transformIncidentTypeToDTO(incidentType: IncidentType): IncidentTypeDTO {
  return {
    id: incidentType.id.attributes.value,
    createdAt: incidentType.createdAt.toISOString(),
    updatedAt: incidentType.updatedAt.toISOString(),
    createdBy: incidentType.createdBy.attributes.value,
    updatedBy: incidentType.updatedBy.attributes.value,
    attributes: {
      tenantId: incidentType.attributes.tenantId.attributes.value,
      value: incidentType.attributes.value,
      active: incidentType.attributes.active,
      description: incidentType.attributes.description,
    },
  };
}
