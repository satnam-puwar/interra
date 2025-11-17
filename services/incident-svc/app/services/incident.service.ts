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
  IIncidentPublisher,
  PublicIncidentEvent,
} from '@domain/interfaces';
import type { IAuthorizationService, Principal } from '@intterra/authz';
import {
  Incident,
  Perimeter,
  WildfireMetadata,
  type Agency,
  type CommandTeam,
  type County,
} from '@domain/entities';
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
    private readonly incidentPublisher: IIncidentPublisher | null = null,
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

    // Update incident fields using entity methods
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
    if (payload.incidentTypeId !== undefined) {
      incident.updateIncidentType(payload.incidentTypeId, userId);
    }
    if (payload.incidentSubTypeId !== undefined) {
      incident.updateIncidentSubType(payload.incidentSubTypeId, userId);
    }
    if (payload.state !== undefined) {
      incident.updateState(payload.state, userId);
    }
    if (payload.workspaceId !== undefined) {
      incident.updateWorkspace(payload.workspaceId, userId);
    }
    if (payload.incidentCommandTeam !== undefined) {
      incident.updateIncidentCommandTeam(payload.incidentCommandTeam, userId);
    }
    if (payload.locationDescription !== undefined) {
      incident.updateLocationDescription(payload.locationDescription, userId);
    }
    if (payload.geom !== undefined) {
      incident.updateGeometry(payload.geom, userId);
    }
    if (payload.hasAttachments !== undefined) {
      incident.updateHasAttachments(payload.hasAttachments, userId);
    }
    if (payload.parentIncidentId !== undefined) {
      incident.updateParentIncident(payload.parentIncidentId, userId);
    }
    if (payload.hyperlinks !== undefined) {
      incident.updateHyperlinks(payload.hyperlinks, userId);
    }
    if (payload.imageUrls !== undefined) {
      incident.updateHyperlinks(payload.imageUrls, userId);
    }

    // Save the incident in the database (using upsert)
    const updatedIncident = await this.incidentRepo.save(incident);

    // Handle related entities updates in parallel where possible
    const updatePromises: Promise<unknown>[] = [];

    // Update counties if provided
    if (payload.countyIds !== undefined) {
      updatePromises.push(this.incidentRepo.replaceIncidentCounties(incidentId, payload.countyIds, tenantId, userId));
    }

    // Update agencies if provided
    if (payload.agencyIds !== undefined) {
      updatePromises.push(this.incidentRepo.replaceIncidentAgencies(incidentId, payload.agencyIds, tenantId, userId));
    }

    // Update wildfire metadata if provided
    if (payload.wildfireMetadata) {
      const existingWildfireMetadata = await this.wildfireMetadataRepo.getByIncidentId(incidentId, tenantId);

      if (existingWildfireMetadata) {
        // Update existing wildfire metadata using entity methods
        if (payload.wildfireMetadata.cause !== undefined) {
          existingWildfireMetadata.updateCause(payload.wildfireMetadata.cause, userId);
        }
        if (payload.wildfireMetadata.acresBurned !== undefined) {
          existingWildfireMetadata.updateAcresBurned(payload.wildfireMetadata.acresBurned, userId);
        }
        if (payload.wildfireMetadata.fuelType !== undefined) {
          existingWildfireMetadata.updateFuelType(payload.wildfireMetadata.fuelType, userId);
        }
        if (payload.wildfireMetadata.containmentPercentage !== undefined) {
          existingWildfireMetadata.updateContainmentPercentage(payload.wildfireMetadata.containmentPercentage, userId);
        }
        if (payload.wildfireMetadata.expectedFullContainmentDate !== undefined) {
          existingWildfireMetadata.updateExpectedFullContainmentDate(
            payload.wildfireMetadata.expectedFullContainmentDate,
            userId,
          );
        }
        if (payload.wildfireMetadata.controlDate !== undefined) {
          existingWildfireMetadata.updateControlDate(payload.wildfireMetadata.controlDate, userId);
        }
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
        // Update existing active perimeter using entity methods
        if (payload.perimeter.name !== undefined) {
          activePerimeter.updateName(payload.perimeter.name, userId);
        }
        if (payload.perimeter.description !== undefined) {
          activePerimeter.updateDescription(payload.perimeter.description, userId);
        }
        if (payload.perimeter.active !== undefined) {
          activePerimeter.updateActive(payload.perimeter.active, userId);
        }
        if (payload.perimeter.affectedArea !== undefined) {
          activePerimeter.updateAffectedArea(payload.perimeter.affectedArea, userId);
        }
        if (payload.perimeter.affectedAreaUnitOfMeasure !== undefined) {
          activePerimeter.updateAffectedAreaUnitOfMeasure(payload.perimeter.affectedAreaUnitOfMeasure, userId);
        }
        if (payload.perimeter.geom !== undefined) {
          activePerimeter.updateGeometry(payload.perimeter.geom, userId);
        }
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

  /**
   * Get incident details for publishing without authorization checks
   * This is used internally for publishing public incidents
   */
  private async getIncidentDetailsForPublishing(
    incidentId: UUID,
    tenantId: UUID,
  ): Promise<{
    incident: Incident;
    counties: County[];
    agencies: Agency[];
    commandTeam?: CommandTeam;
    wildfireMetadata?: WildfireMetadata;
    perimeters: Perimeter[];
  }> {
    const [incident, counties, agencies, wildfireMetadata, perimeters] = await Promise.all([
      this.incidentRepo.getById(incidentId, tenantId),
      this.countyRepo.getByIncidentId(incidentId, tenantId),
      this.agencyRepo.getByIncidentId(incidentId, tenantId),
      this.wildfireMetadataRepo.getByIncidentId(incidentId, tenantId),
      this.perimeterRepo.getByIncidentId(incidentId, tenantId),
    ]);

    if (!incident) {
      throw new NotFoundError(`Incident with id ${incidentId.attributes.value} not found`);
    }

    // Get command team if present
    const commandTeam = incident.attributes.incidentCommandTeam
      ? await this.commandTeamRepo.getById(incident.attributes.incidentCommandTeam, tenantId)
      : undefined;

    return {
      incident,
      counties,
      agencies,
      ...(commandTeam && { commandTeam }),
      ...(wildfireMetadata && { wildfireMetadata }),
      perimeters,
    };
  }

  /**
   * Publish a public incident to Service Bus Queue
   * Validates that incident is public before publishing
   */
  async publishIncident(incidentId: UUID, tenantId: UUID, principal: Principal): Promise<void> {
    // Check authorization
    await this.authz.enforceOrThrow(principal, 'incident:publish', {
      kind: 'incident',
      id: incidentId.attributes.value,
      tenant: tenantId,
      service: SERVICE_NAME,
      uri: `tenant/${tenantId.attributes.value}/incident/${incidentId.attributes.value}`,
    });

    // Skip if publisher is not configured
    if (!this.incidentPublisher) {
      throw new Error('Incident publisher is not configured');
    }

    // Fetch incident details
    const details = await this.getIncidentDetailsForPublishing(incidentId, tenantId);

    // Verify incident is public
    if (!details.incident.attributes.isPublic) {
      throw new Error('Only public incidents can be published');
    }

    // Create the event
    const event: PublicIncidentEvent = {
      incident: details.incident,
      counties: details.counties,
      agencies: details.agencies,
      ...(details.commandTeam && { commandTeam: details.commandTeam }),
      ...(details.wildfireMetadata && { wildfireMetadata: details.wildfireMetadata }),
      perimeters: details.perimeters,
      eventType: 'CREATED',
      publishedAt: Date.now(),
    };

    // Publish to Service Bus
    await this.incidentPublisher.publish(event);
  }
}
