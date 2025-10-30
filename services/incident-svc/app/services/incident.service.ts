import type {
  IIncidentRepository,
  IIncidentService,
  IIncidentStatusRepository,
  IIncidentTypeRepository,
  CreateIncidentPayload,
  IncidentDetailsServiceData,
  IncidentListQuery,
  IncidentListServiceData,
  ICountyRepository,
  IAgencyRepository,
  ICommandTeamRepository,
  IPerimeterRepository,
  IWildfireMetadataRepository,
} from '@domain/interfaces';
import type { IAuthorizationService, Principal } from '@intterra/authz';
import { Incident } from '@domain/entities';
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
  ) {}

  async createIncident(
    payload: CreateIncidentPayload,
    tenantId: UUID,
    principal: Principal,
  ): Promise<Incident> {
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
    const [countyDetails, agencyDetails, commandTeamDetails, wildfireMetadata, perimeters] =
      await Promise.all([
        this.countyRepo.getByIncidentId(incidentId, tenantId),
        this.agencyRepo.getByIncidentId(incidentId, tenantId),
        incident.attributes.incidentCommandTeam
          ? this.commandTeamRepo.getById(incident.attributes.incidentCommandTeam, tenantId)
          : Promise.resolve(undefined),
        this.wildfireMetadataRepo.getByIncidentId(incidentId, tenantId),
        this.perimeterRepo.getByIncidentId(incidentId, tenantId),
      ]);

    return {
      incident,
      countyDetails,
      agencyDetails,
      commandTeamDetails: commandTeamDetails ?? undefined,
      wildfireMetadata: wildfireMetadata ?? undefined,
      perimeters,
    };
  }

  async getIncidentList(
    query: IncidentListQuery,
    principal: Principal,
  ): Promise<IncidentListServiceData> {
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
          this.incidentStatusRepo.getById(incident.incidentStatusId),
          this.incidentTypeRepo.getById(incident.incidentTypeId),
          this.agencyRepo.getByIncidentId(incident.id, query.tenantId),
        ]);

        if (!incidentStatusDetails) {
          throw new NotFoundError(
            `Incident status with id ${incident.incidentStatusId.attributes.value} not found`,
          );
        }

        if (!incidentTypeDetails) {
          throw new NotFoundError(
            `Incident type with id ${incident.incidentTypeId.attributes.value} not found`,
          );
        }

        return {
          id: incident.id,
          createdAt: incident.createdAt,
          updatedAt: incident.updatedAt,
          createdBy: incident.createdBy,
          updatedBy: incident.updatedBy,
          name: incident.name,
          description: incident.description,
          incidentStatus: incidentStatusDetails,
          incidentType: incidentTypeDetails,
          state: incident.state,
          startedAt: incident.startedAt,
          endedAt: incident.endedAt,
          isPublic: incident.isPublic,
          locationDescription: incident.locationDescription,
          geom: incident.geom,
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
