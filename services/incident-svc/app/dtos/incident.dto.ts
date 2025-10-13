import type { Incident } from '@domain/entities';

export interface CreateIncidentRequestDTO {
  name: string;
  description?: string | null;
  incidentTypeId: string;
  incidentSubTypeId?: string | null;
  incidentStatus: string;
  state: string;
  counties?: string[] | null;
  startedAt: string;
  endedAt?: string | null;
  workspaceId?: string | null;
  incidentCommandTeam?: string | null;
  adminUnits?: string[] | null;
  locationDescription?: string | null;
  geom?: unknown | null;
  isPublic?: boolean;
  hasAttachments?: boolean;
  parentIncidentId?: string | null;
  hyperlinks?: unknown[] | null;
}

export interface IncidentDTO {
  id: string;
  createdAt: string;
  updatedAt: string;
  createdBy: string;
  updatedBy: string;
  attributes: {
    tenantId: string;
    name: string;
    description: string | null;
    incidentTypeId: string;
    incidentSubTypeId: string | null;
    incidentStatus: string;
    state: string;
    counties: string[] | null;
    startedAt: string;
    endedAt: string | null;
    workspaceId: string | null;
    incidentCommandTeam: string | null;
    adminUnits: string[] | null;
    locationDescription: string | null;
    geom: unknown | null;
    isPublic: boolean;
    hasAttachments: boolean;
    parentIncidentId: string | null;
    hyperlinks: unknown[] | null;
  };
}

export function transformIncidentToDTO(incident: Incident): IncidentDTO {
  return {
    id: incident.id.attributes.value,
    createdAt: incident.createdAt.toISOString(),
    updatedAt: incident.updatedAt.toISOString(),
    createdBy: incident.createdBy.attributes.value,
    updatedBy: incident.updatedBy.attributes.value,
    attributes: {
      tenantId: incident.attributes.tenantId.attributes.value,
      name: incident.attributes.name,
      description: incident.attributes.description,
      incidentTypeId: incident.attributes.incidentTypeId.attributes.value,
      incidentSubTypeId: incident.attributes.incidentSubTypeId?.attributes.value ?? null,
      incidentStatus: incident.attributes.incidentStatus.attributes.value,
      state: incident.attributes.state,
      counties: incident.attributes.counties,
      startedAt: incident.attributes.startedAt.toISOString(),
      endedAt: incident.attributes.endedAt?.toISOString() ?? null,
      workspaceId: incident.attributes.workspaceId?.attributes.value ?? null,
      incidentCommandTeam: incident.attributes.incidentCommandTeam?.attributes.value ?? null,
      adminUnits: incident.attributes.adminUnits,
      locationDescription: incident.attributes.locationDescription,
      geom: incident.attributes.geom,
      isPublic: incident.attributes.isPublic,
      hasAttachments: incident.attributes.hasAttachments,
      parentIncidentId: incident.attributes.parentIncidentId?.attributes.value ?? null,
      hyperlinks: incident.attributes.hyperlinks,
    },
  };
}
