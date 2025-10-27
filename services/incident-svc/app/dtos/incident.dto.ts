import type { Incident } from '@domain/entities';
import type { IncidentDetailsServiceData } from '@domain/interfaces/incident-service.interface';
import type { CountyDetailsDTO } from './county-details.dto';
import type { AgencyDetailsDTO } from './agency-details.dto';
import type { CommandTeamDetailsDTO } from './command-team-details.dto';
import type { WildfireMetadataDTO } from './wildfire-metadata.dto';
import type { PerimeterDTO } from './perimeter.dto';
import type { Point } from 'geojson';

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

export interface IncidentDetailsDTO {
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
    geom: Point | null;
    isPublic: boolean;
    hasAttachments: boolean;
    parentIncidentId: string | null;
    hyperlinks: unknown[] | null;
    countyDetails: CountyDetailsDTO[];
    agencyDetails: AgencyDetailsDTO[];
    commandTeamDetails: CommandTeamDetailsDTO | null;
    wildfireMetadata: WildfireMetadataDTO | null;
    perimeters: PerimeterDTO[];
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
      description: incident.attributes.description ?? null,
      incidentTypeId: incident.attributes.incidentTypeId.attributes.value,
      incidentSubTypeId: incident.attributes.incidentSubTypeId?.attributes.value ?? null,
      incidentStatus: incident.attributes.incidentStatus.attributes.value,
      state: incident.attributes.state,
      counties: incident.attributes.counties ?? null,
      startedAt: incident.attributes.startedAt.toISOString(),
      endedAt: incident.attributes.endedAt?.toISOString() ?? null,
      workspaceId: incident.attributes.workspaceId?.attributes.value ?? null,
      incidentCommandTeam: incident.attributes.incidentCommandTeam?.attributes.value ?? null,
      adminUnits: incident.attributes.adminUnits ?? null,
      locationDescription: incident.attributes.locationDescription ?? null,
      geom: incident.attributes.geom,
      isPublic: incident.attributes.isPublic,
      hasAttachments: incident.attributes.hasAttachments,
      parentIncidentId: incident.attributes.parentIncidentId?.attributes.value ?? null,
      hyperlinks: incident.attributes.hyperlinks ?? null,
    },
  };
}

export function transformIncidentDetailsToDTO(
  data: IncidentDetailsServiceData,
): IncidentDetailsDTO {
  return {
    id: data.incident.id.attributes.value,
    createdAt: data.incident.createdAt.toISOString(),
    updatedAt: data.incident.updatedAt.toISOString(),
    createdBy: data.incident.createdBy.attributes.value,
    updatedBy: data.incident.updatedBy.attributes.value,
    attributes: {
      tenantId: data.incident.attributes.tenantId.attributes.value,
      name: data.incident.attributes.name,
      description: data.incident.attributes.description ?? null,
      incidentTypeId: data.incident.attributes.incidentTypeId.attributes.value,
      incidentSubTypeId: data.incident.attributes.incidentSubTypeId?.attributes.value ?? null,
      incidentStatus: data.incident.attributes.incidentStatus.attributes.value,
      state: data.incident.attributes.state,
      counties: data.incident.attributes.counties ?? null,
      startedAt: data.incident.attributes.startedAt.toISOString(),
      endedAt: data.incident.attributes.endedAt?.toISOString() ?? null,
      workspaceId: data.incident.attributes.workspaceId?.attributes.value ?? null,
      incidentCommandTeam: data.incident.attributes.incidentCommandTeam?.attributes.value ?? null,
      adminUnits: data.incident.attributes.adminUnits ?? null,
      locationDescription: data.incident.attributes.locationDescription ?? null,
      geom: data.incident.attributes.geom ?? null,
      isPublic: data.incident.attributes.isPublic,
      hasAttachments: data.incident.attributes.hasAttachments,
      parentIncidentId: data.incident.attributes.parentIncidentId?.attributes.value ?? null,
      hyperlinks: data.incident.attributes.hyperlinks ?? null,
      countyDetails: data.countyDetails.map(county => ({
        id: county.id.attributes.value,
        name: county.name,
        stateId: county.stateId.attributes.value,
      })),
      agencyDetails: data.agencyDetails.map(agency => ({
        id: agency.id.attributes.value,
        name: agency.name,
        tenantId: agency.tenantId.attributes.value,
      })),
      commandTeamDetails: data.commandTeamDetails
        ? {
            id: data.commandTeamDetails.id.attributes.value,
            name: data.commandTeamDetails.name,
            description: data.commandTeamDetails.description,
            tenantId: data.commandTeamDetails.tenantId.attributes.value,
          }
        : null,
      wildfireMetadata: data.wildfireMetadata
        ? {
            id: data.wildfireMetadata.id.attributes.value,
            incidentId: data.wildfireMetadata.incidentId.attributes.value,
            cause: data.wildfireMetadata.cause?.attributes.value ?? null,
            acresBurned: data.wildfireMetadata.acresBurned,
            fuelType: data.wildfireMetadata.fuelType,
            containmentPercentage: data.wildfireMetadata.containmentPercentage,
            expectedFullContainmentDate:
              data.wildfireMetadata.expectedFullContainmentDate?.toISOString() ?? null,
            createdAt: data.wildfireMetadata.createdAt.toISOString(),
            updatedAt: data.wildfireMetadata.updatedAt.toISOString(),
          }
        : null,
      perimeters: data.perimeters.map(perimeter => ({
        id: perimeter.id.attributes.value,
        incidentId: perimeter.incidentId.attributes.value,
        active: perimeter.active,
        affectedArea: perimeter.affectedArea,
        affectedAreaUnitOfMeasure: perimeter.affectedAreaUnitOfMeasure,
        geom: perimeter.geom,
        createdAt: perimeter.createdAt.toISOString(),
        updatedAt: perimeter.updatedAt.toISOString(),
      })),
    },
  };
}
