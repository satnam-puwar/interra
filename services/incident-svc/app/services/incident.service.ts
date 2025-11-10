import type {
  IIncidentRepository,
  IIncidentService,
  IIncidentStatusRepository,
  IIncidentTypeRepository,
  CreateIncidentPayload,
  UpdateIncidentPayload,
  IncidentDetailsServiceData,
  IncidentListQuery,
  IncidentListServiceData,
  ICountyRepository,
  IAgencyRepository,
  ICommandTeamRepository,
  IPerimeterRepository,
  IWildfireMetadataRepository,
  IResourceUrlRepository,
} from '@domain/interfaces';
import type { IAuthorizationService, Principal } from '@intterra/authz';
import { Incident, Perimeter, WildfireMetadata } from '@domain/entities';
import { SERVICE_NAME } from 'service-name';
import type { UUID } from '@intterra/shared-domain/value-objects';
import { NotFoundError } from '@intterra/errors';

export class IncidentService implements IIncidentService {
  constructor(
    private readonly authz: IAuthorizationService,
    private readonly incidentRepo: IIncidentRepository,
    private readonly incidentStatusRepo: IIncidentStatusRepository,
    private readonly incidentTypeRepo: IIncidentTypeRepository,
    private readonly countyRepo: ICountyRepository,
    private readonly agencyRepo: IAgencyRepository,
    private readonly commandTeamRepo: ICommandTeamRepository,
    private readonly perimeterRepo: IPerimeterRepository,
    private readonly wildfireMetadataRepo: IWildfireMetadataRepository,
    private readonly resourceUrlRepo: IResourceUrlRepository,
  ) {}

  async createIncident(payload: CreateIncidentPayload, tenantId: UUID, principal: Principal): Promise<Incident> {
    const { userId } = principal;

    await this.authz.enforceOrThrow(principal, 'incident:create', {
      kind: 'incident',
      name: payload.name,
      tenant: tenantId,
      service: SERVICE_NAME,
      uri: `tenant/${tenantId.attributes.value}/incident`,
    });
    const incident = Incident.create(
      {
        ...payload,
        tenantId,
        isPublic: payload.isPublic ?? false,
        hasAttachments: payload.hasAttachments ?? false,
      },
      userId,
      userId,
    );

    return this.incidentRepo.save(incident);
  }

  async getIncidentDetails(
    incidentId: UUID,
    tenantId: UUID,
    principal: Principal,
  ): Promise<IncidentDetailsServiceData> {
    await this.authz.enforceOrThrow(principal, 'incident:read', {
      kind: 'incident',
      id: incidentId.attributes.value,
      tenant: tenantId,
      service: SERVICE_NAME,
      uri: `tenant/${tenantId.attributes.value}/incident/${incidentId.attributes.value}`,
    });

    // Get the incident first
    const incident = await this.incidentRepo.getById(incidentId, tenantId);

    if (!incident) {
      throw new NotFoundError(`Incident with id ${incidentId.attributes.value} not found`);
    }

    // Fetch all related entities in parallel
    const [countyDetails, agencyDetails, commandTeamDetails, wildfireMetadata, perimeters, resourceUrls] =
      await Promise.all([
        this.countyRepo.getByIncidentId(incidentId, tenantId),
        this.agencyRepo.getByIncidentId(incidentId, tenantId),
        incident.attributes.incidentCommandTeam
          ? this.commandTeamRepo.getById(incident.attributes.incidentCommandTeam, tenantId)
          : Promise.resolve(undefined),
        this.wildfireMetadataRepo.getByIncidentId(incidentId, tenantId),
        this.perimeterRepo.getByIncidentId(incidentId, tenantId),
        this.resourceUrlRepo.getByIncidentId(incidentId),
      ]);

    return {
      incident,
      countyDetails,
      agencyDetails,
      commandTeamDetails: commandTeamDetails ?? undefined,
      wildfireMetadata: wildfireMetadata ?? undefined,
      perimeters,
      resourceUrls,
    };
  }

  async updateIncident(
    incidentId: UUID,
    payload: UpdateIncidentPayload,
    tenantId: UUID,
    principal: Principal,
  ): Promise<Incident> {
    const { userId } = principal;

    await this.authz.enforceOrThrow(principal, 'incident:update', {
      kind: 'incident',
      id: incidentId.attributes.value,
      tenant: tenantId,
      service: SERVICE_NAME,
      uri: `tenant/${tenantId.attributes.value}/incident/${incidentId.attributes.value}`,
    });

    // Get existing incident
    const incident = await this.incidentRepo.getById(incidentId, tenantId);
    if (!incident) {
      throw new NotFoundError(`Incident with id ${incidentId.attributes.value} not found`);
    }

    // Update incident fields if provided
    if (payload.name !== undefined) {
      incident.updateName(payload.name, userId);
    }
    if (payload.description !== undefined) {
      incident.updateDescription(payload.description, userId);
    }
    if (payload.incidentStatus !== undefined) {
      incident.updateStatus(payload.incidentStatus, userId);
    }
    if (payload.startedAt !== undefined) {
      incident.updateStartedAt(payload.startedAt, userId);
    }
    if (payload.endedAt !== undefined) {
      incident.updateEndedAt(payload.endedAt, userId);
    }
    if (payload.isPublic !== undefined) {
      if (payload.isPublic) {
        incident.markAsPublic(userId);
      } else {
        incident.markAsPrivate(userId);
      }
    }

    // Update other fields directly on attributes
    let hasUpdates = false;
    if (payload.incidentTypeId !== undefined) {
      incident.attributes.incidentTypeId = payload.incidentTypeId;
      hasUpdates = true;
    }
    if (payload.incidentSubTypeId !== undefined) {
      incident.attributes.incidentSubTypeId = payload.incidentSubTypeId;
      hasUpdates = true;
    }
    if (payload.state !== undefined) {
      incident.attributes.state = payload.state;
      hasUpdates = true;
    }
    if (payload.workspaceId !== undefined) {
      incident.attributes.workspaceId = payload.workspaceId;
      hasUpdates = true;
    }
    if (payload.incidentCommandTeam !== undefined) {
      incident.attributes.incidentCommandTeam = payload.incidentCommandTeam;
      hasUpdates = true;
    }
    if (payload.locationDescription !== undefined) {
      incident.attributes.locationDescription = payload.locationDescription;
      hasUpdates = true;
    }
    if (payload.geom !== undefined) {
      incident.attributes.geom = payload.geom;
      hasUpdates = true;
    }
    if (payload.hasAttachments !== undefined) {
      incident.attributes.hasAttachments = payload.hasAttachments;
      hasUpdates = true;
    }
    if (payload.parentIncidentId !== undefined) {
      incident.attributes.parentIncidentId = payload.parentIncidentId;
      hasUpdates = true;
    }
    if (payload.hyperlinks !== undefined) {
      incident.attributes.hyperlinks = payload.hyperlinks;
      hasUpdates = true;
    }
    if (payload.imageUrls !== undefined) {
      incident.attributes.hyperlinks = payload.imageUrls;
      hasUpdates = true;
    }

    // Set updatedBy for any manual attribute updates
    if (hasUpdates) {
      incident.updatedBy = userId;
    }

    // Update the incident in the database
    const updatedIncident = await this.incidentRepo.update(incident);

    // Handle related entities updates in parallel where possible
    const updatePromises: Promise<unknown>[] = [];

    // Update counties if provided
    if (payload.countyIds !== undefined) {
      updatePromises.push(this.countyRepo.replaceIncidentCounties(incidentId, payload.countyIds, tenantId, userId));
    }

    // Update agencies if provided
    if (payload.agencyIds !== undefined) {
      updatePromises.push(this.agencyRepo.replaceIncidentAgencies(incidentId, payload.agencyIds, tenantId, userId));
    }

    // Update wildfire metadata if provided
    if (payload.wildfireMetadata) {
      const existingWildfireMetadata = await this.wildfireMetadataRepo.getByIncidentId(incidentId, tenantId);

      if (existingWildfireMetadata) {
        // Update existing wildfire metadata
        if (payload.wildfireMetadata.cause !== undefined) {
          existingWildfireMetadata.attributes.cause = payload.wildfireMetadata.cause;
        }
        if (payload.wildfireMetadata.acresBurned !== undefined) {
          existingWildfireMetadata.attributes.acresBurned = payload.wildfireMetadata.acresBurned;
        }
        if (payload.wildfireMetadata.fuelType !== undefined) {
          existingWildfireMetadata.attributes.fuelType = payload.wildfireMetadata.fuelType;
        }
        if (payload.wildfireMetadata.containmentPercentage !== undefined) {
          existingWildfireMetadata.attributes.containmentPercentage = payload.wildfireMetadata.containmentPercentage;
        }
        if (payload.wildfireMetadata.expectedFullContainmentDate !== undefined) {
          existingWildfireMetadata.attributes.expectedFullContainmentDate =
            payload.wildfireMetadata.expectedFullContainmentDate;
        }
        if (payload.wildfireMetadata.controlDate !== undefined) {
          existingWildfireMetadata.attributes.controlDate = payload.wildfireMetadata.controlDate;
        }
        existingWildfireMetadata.updatedBy = userId;
        updatePromises.push(this.wildfireMetadataRepo.save(existingWildfireMetadata));
      } else {
        // Create new wildfire metadata
        const wildfireMetadata = WildfireMetadata.create(
          {
            tenantId,
            incidentId,
            cause: payload.wildfireMetadata.cause,
            acresBurned: payload.wildfireMetadata.acresBurned,
            fuelType: payload.wildfireMetadata.fuelType,
            containmentPercentage: payload.wildfireMetadata.containmentPercentage ?? 0,
            expectedFullContainmentDate: payload.wildfireMetadata.expectedFullContainmentDate,
            controlDate: payload.wildfireMetadata.controlDate,
          },
          userId,
          userId,
        );
        updatePromises.push(this.wildfireMetadataRepo.save(wildfireMetadata));
      }
    }

    // Update perimeter if provided
    if (payload.perimeter) {
      const existingPerimeters = await this.perimeterRepo.getByIncidentId(incidentId, tenantId);
      const activePerimeter = existingPerimeters.find(p => p.attributes.active);

      if (activePerimeter) {
        // Update existing active perimeter
        if (payload.perimeter.name !== undefined) {
          activePerimeter.attributes.name = payload.perimeter.name;
        }
        if (payload.perimeter.description !== undefined) {
          activePerimeter.attributes.description = payload.perimeter.description;
        }
        if (payload.perimeter.active !== undefined) {
          activePerimeter.attributes.active = payload.perimeter.active;
        }
        if (payload.perimeter.affectedArea !== undefined) {
          activePerimeter.attributes.affectedArea = payload.perimeter.affectedArea;
        }
        if (payload.perimeter.affectedAreaUnitOfMeasure !== undefined) {
          activePerimeter.attributes.affectedAreaUnitOfMeasure = payload.perimeter.affectedAreaUnitOfMeasure;
        }
        if (payload.perimeter.geom !== undefined) {
          activePerimeter.attributes.geom = payload.perimeter.geom;
        }
        activePerimeter.updatedBy = userId;
        updatePromises.push(this.perimeterRepo.save(activePerimeter));
      } else {
        // Create new perimeter
        const perimeter = Perimeter.create(
          {
            tenantId,
            incidentId,
            active: payload.perimeter.active ?? true,
            affectedArea: payload.perimeter.affectedArea,
            affectedAreaUnitOfMeasure: payload.perimeter.affectedAreaUnitOfMeasure,
            geom: payload.perimeter.geom,
            name: payload.perimeter.name,
            description: payload.perimeter.description,
          },
          userId,
          userId,
        );
        updatePromises.push(this.perimeterRepo.save(perimeter));
      }
    }

    // Replace resource URLs if provided
    if (payload.resourceUrls !== undefined) {
      updatePromises.push(this.resourceUrlRepo.replaceIncidentResourceUrls(incidentId, payload.resourceUrls, userId));
    }

    // Wait for all updates to complete
    await Promise.all(updatePromises);

    return updatedIncident;
  }

  async getIncidentList(query: IncidentListQuery, principal: Principal): Promise<IncidentListServiceData> {
    await this.authz.enforceOrThrow(principal, 'incident:read', {
      kind: 'incident',
      tenant: query.tenantId,
      service: SERVICE_NAME,
      uri: `tenant/${query.tenantId.attributes.value}/incident`,
    });

    // Build repo query following the conditional pattern
    const repoQuery: {
      tenantId: UUID;
      filters?: Record<string, unknown>;
      sort?: { field: string; direction: 'asc' | 'desc' };
      pagination?: { page: number; limit: number };
    } = {
      tenantId: query.tenantId,
    };

    // Add pagination if provided
    if (query.pagination) {
      repoQuery.pagination = query.pagination;
    }

    // Build filters object only with defined values
    if (query.filters) {
      const filters: Record<string, unknown> = {};

      if (query.filters.search !== undefined) {
        filters.search = query.filters.search;
      }

      if (query.filters.incidentStatus !== undefined) {
        filters.incidentStatus = query.filters.incidentStatus;
      }

      if (query.filters.incidentTypeId !== undefined) {
        filters.incidentTypeId = query.filters.incidentTypeId;
      }

      if (query.filters.agencyIds !== undefined) {
        filters.agencyIds = query.filters.agencyIds;
      }

      if (query.filters.isPublic !== undefined) {
        filters.isPublic = query.filters.isPublic;
      }

      if (query.filters.startDate !== undefined) {
        filters.startDate = new Date(query.filters.startDate);
      }

      // Add filters to query if any exist
      if (Object.keys(filters).length > 0) {
        repoQuery.filters = filters;
      }
    }

    // Build sort object
    if (query.sort) {
      repoQuery.sort = query.sort;
    }

    // Get the incident list from repository
    const incidentListResult = await this.incidentRepo.getIncidentList(repoQuery);

    // Fetch status, type, and agencies for all incidents in parallel
    const incidentsWithDetails = await Promise.all(
      incidentListResult.incidents.map(async incident => {
        const [incidentStatusDetails, incidentTypeDetails, agencyDetails] = await Promise.all([
          this.incidentStatusRepo.getById(incident.attributes.incidentStatus),
          this.incidentTypeRepo.getById(incident.attributes.incidentTypeId),
          this.agencyRepo.getByIncidentId(incident.id, query.tenantId),
        ]);

        if (!incidentStatusDetails) {
          throw new NotFoundError(
            `Incident status with id ${incident.attributes.incidentStatus.attributes.value} not found`,
          );
        }

        if (!incidentTypeDetails) {
          throw new NotFoundError(
            `Incident type with id ${incident.attributes.incidentTypeId.attributes.value} not found`,
          );
        }

        return {
          incident,
          incidentStatus: incidentStatusDetails,
          incidentType: incidentTypeDetails,
          agencies: agencyDetails,
        };
      }),
    );

    return {
      incidents: incidentsWithDetails,
      pagination: incidentListResult.pagination,
    };
  }
}
