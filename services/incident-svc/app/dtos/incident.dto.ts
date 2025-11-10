import type { Incident } from '@domain/entities';
import type {
  IncidentDetailsServiceData,
  IncidentListServiceData,
} from '@domain/interfaces/incident-service.interface';
import type { WildfireMetadataDTO } from './wildfire-metadata.dto';
import type { PerimeterDTO } from './perimeter.dto';
import type { Point } from 'geojson';
import { transformCountyToDTO, type CountyDTO } from './county.dto';
import { transformAgencyToDTO, type AgencyDTO } from './agency.dto';
import { transformCommandTeamToDTO, type CommandTeamDTO } from './command-team.dto';
import { transformResourceUrlToDTO, type ResourceUrlDTO } from './resource-url.dto';
import { transformIncidentStatusToDTO, type IncidentStatusDTO } from './incident-status.dto';
import { transformIncidentTypeToDTO, type IncidentTypeDTO } from './incident-type.dto';

export interface IncidentDTO {
  id: string;
  createdAt: string;
  updatedAt: string;
  createdBy: string;
  updatedBy: string;
  attributes: {
    tenantId: string;
    name: string;
    description?: string | undefined;
    incidentTypeId: string;
    incidentSubTypeId?: string | undefined;
    incidentStatus: string;
    state: string;
    counties?: string[] | undefined;
    startedAt: string;
    endedAt?: string | undefined;
    workspaceId?: string | undefined;
    incidentCommandTeam?: string | undefined;
    adminUnits?: string[] | undefined;
    locationDescription?: string | undefined;
    geom?: Point | undefined;
    isPublic: boolean;
    hasAttachments: boolean;
    parentIncidentId?: string | undefined;
    hyperlinks?: unknown[] | undefined;
  };
}

export interface IncidentListItemDTO {
  id: string;
  createdAt: string;
  updatedAt: string;
  createdBy: string;
  updatedBy: string;
  attributes: {
    name: string;
    description?: string | undefined;
    incidentStatus: IncidentStatusDTO;
    incidentType: IncidentTypeDTO;
    state: string;
    startedAt: string;
    endedAt?: string | undefined;
    isPublic: boolean;
    locationDescription?: string | undefined;
    geom?: Point | undefined;
    agencies: AgencyDTO[];
  };
}

export interface IncidentListResponseDTO {
  incidents: IncidentListItemDTO[];
  pagination: {
    total: number;
    page: number;
    limit: number;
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
    description?: string | undefined;
    incidentTypeId: string;
    incidentSubTypeId?: string | undefined;
    incidentStatus: string;
    state: string;
    counties?: string[] | undefined;
    startedAt: string;
    endedAt?: string | undefined;
    workspaceId?: string | undefined;
    incidentCommandTeam?: string | undefined;
    adminUnits?: string[] | undefined;
    locationDescription?: string | undefined;
    geom?: Point | undefined;
    isPublic: boolean;
    hasAttachments: boolean;
    parentIncidentId?: string | undefined;
    hyperlinks?: unknown[] | undefined;
    countyDetails: CountyDTO[];
    agencyDetails: AgencyDTO[];
    commandTeamDetails?: CommandTeamDTO | undefined;
    wildfireMetadata?: WildfireMetadataDTO | undefined;
    perimeters: PerimeterDTO[];
    resourceUrls: ResourceUrlDTO[];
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
      incidentSubTypeId: incident.attributes.incidentSubTypeId?.attributes.value,
      incidentStatus: incident.attributes.incidentStatus.attributes.value,
      state: incident.attributes.state,
      counties: incident.attributes.counties,
      startedAt: incident.attributes.startedAt.toISOString(),
      endedAt: incident.attributes.endedAt?.toISOString(),
      workspaceId: incident.attributes.workspaceId?.attributes.value,
      incidentCommandTeam: incident.attributes.incidentCommandTeam?.attributes.value,
      adminUnits: incident.attributes.adminUnits,
      locationDescription: incident.attributes.locationDescription,
      geom: incident.attributes.geom,
      isPublic: incident.attributes.isPublic,
      hasAttachments: incident.attributes.hasAttachments,
      parentIncidentId: incident.attributes.parentIncidentId?.attributes.value,
      hyperlinks: incident.attributes.hyperlinks,
    },
  };
}

export function transformIncidentListToDTO(data: IncidentListServiceData): IncidentListResponseDTO {
  return {
    incidents: data.incidents.map(item => ({
      id: item.incident.id.attributes.value,
      createdAt: item.incident.createdAt.toISOString(),
      updatedAt: item.incident.updatedAt.toISOString(),
      createdBy: item.incident.createdBy.attributes.value,
      updatedBy: item.incident.updatedBy.attributes.value,
      attributes: {
        name: item.incident.attributes.name,
        description: item.incident.attributes.description ?? undefined,
        incidentStatus: transformIncidentStatusToDTO(item.incidentStatus),
        incidentType: transformIncidentTypeToDTO(item.incidentType),
        state: item.incident.attributes.state,
        startedAt: item.incident.attributes.startedAt.toISOString(),
        endedAt: item.incident.attributes.endedAt?.toISOString(),
        isPublic: item.incident.attributes.isPublic,
        locationDescription: item.incident.attributes.locationDescription ?? undefined,
        geom: item.incident.attributes.geom as Point | undefined,
        agencies: item.agencies.map(transformAgencyToDTO),
      },
    })),
    pagination: data.pagination,
  };
}

export function transformIncidentDetailsToDTO(data: IncidentDetailsServiceData): IncidentDetailsDTO {
  return {
    id: data.incident.id.attributes.value,
    createdAt: data.incident.createdAt.toISOString(),
    updatedAt: data.incident.updatedAt.toISOString(),
    createdBy: data.incident.createdBy.attributes.value,
    updatedBy: data.incident.updatedBy.attributes.value,
    attributes: {
      tenantId: data.incident.attributes.tenantId.attributes.value,
      name: data.incident.attributes.name,
      description: data.incident.attributes.description,
      incidentTypeId: data.incident.attributes.incidentTypeId.attributes.value,
      incidentSubTypeId: data.incident.attributes.incidentSubTypeId?.attributes.value,
      incidentStatus: data.incident.attributes.incidentStatus.attributes.value,
      state: data.incident.attributes.state,
      counties: data.incident.attributes.counties,
      startedAt: data.incident.attributes.startedAt.toISOString(),
      endedAt: data.incident.attributes.endedAt?.toISOString(),
      workspaceId: data.incident.attributes.workspaceId?.attributes.value,
      incidentCommandTeam: data.incident.attributes.incidentCommandTeam?.attributes.value,
      adminUnits: data.incident.attributes.adminUnits,
      locationDescription: data.incident.attributes.locationDescription,
      geom: data.incident.attributes.geom,
      isPublic: data.incident.attributes.isPublic,
      hasAttachments: data.incident.attributes.hasAttachments,
      parentIncidentId: data.incident.attributes.parentIncidentId?.attributes.value,
      hyperlinks: data.incident.attributes.hyperlinks,
      countyDetails: data.countyDetails.map(transformCountyToDTO),
      agencyDetails: data.agencyDetails.map(transformAgencyToDTO),
      commandTeamDetails: data.commandTeamDetails ? transformCommandTeamToDTO(data.commandTeamDetails) : undefined,
      wildfireMetadata: data.wildfireMetadata
        ? {
            id: data.wildfireMetadata.id.attributes.value,
            createdAt: data.wildfireMetadata.createdAt.toISOString(),
            updatedAt: data.wildfireMetadata.updatedAt.toISOString(),
            createdBy: data.wildfireMetadata.createdBy.attributes.value,
            updatedBy: data.wildfireMetadata.updatedBy.attributes.value,
            attributes: {
              incidentId: data.wildfireMetadata.incidentId.attributes.value,
              cause: data.wildfireMetadata.cause?.attributes.value,
              acresBurned: data.wildfireMetadata.acresBurned,
              fuelType: data.wildfireMetadata.fuelType,
              containmentPercentage: data.wildfireMetadata.containmentPercentage,
              expectedFullContainmentDate: data.wildfireMetadata.expectedFullContainmentDate?.toISOString(),
              controlDate: data.wildfireMetadata.controlDate?.toISOString(),
            },
          }
        : undefined,
      perimeters: data.perimeters.map(perimeter => ({
        id: perimeter.id.attributes.value,
        createdAt: perimeter.createdAt.toISOString(),
        updatedAt: perimeter.updatedAt.toISOString(),
        createdBy: perimeter.createdBy.attributes.value,
        updatedBy: perimeter.updatedBy.attributes.value,
        attributes: {
          incidentId: perimeter.incidentId.attributes.value,
          active: perimeter.active,
          affectedArea: perimeter.affectedArea,
          affectedAreaUnitOfMeasure: perimeter.affectedAreaUnitOfMeasure,
          geom: perimeter.geom,
          name: perimeter.name,
          description: perimeter.description,
        },
      })),
      resourceUrls: data.resourceUrls.map(transformResourceUrlToDTO),
    },
  };
}
