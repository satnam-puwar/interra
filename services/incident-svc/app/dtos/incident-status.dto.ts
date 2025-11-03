import type { IncidentStatus } from '@domain/entities';

export interface IncidentStatusDTO {
  id: string;
  createdAt: string;
  updatedAt: string;
  createdBy: string;
  updatedBy: string;
  attributes: {
    tenantId: string;
    value: string;
    active: boolean;
  };
}

export function transformIncidentStatusToDTO(incidentStatus: IncidentStatus): IncidentStatusDTO {
  return {
    id: incidentStatus.id.attributes.value,
    createdAt: incidentStatus.createdAt.toISOString(),
    updatedAt: incidentStatus.updatedAt.toISOString(),
    createdBy: incidentStatus.createdBy.attributes.value,
    updatedBy: incidentStatus.updatedBy.attributes.value,
    attributes: {
      tenantId: incidentStatus.attributes.tenantId.attributes.value,
      value: incidentStatus.attributes.value,
      active: incidentStatus.attributes.active,
    },
  };
}
