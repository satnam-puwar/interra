import type {
  IIncidentRepository,
  IIncidentService,
  CreateIncidentPayload,
  IncidentDetailsServiceData,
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
}
