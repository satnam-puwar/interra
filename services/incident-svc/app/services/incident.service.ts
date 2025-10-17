import type {
  IIncidentRepository,
  IIncidentService,
  CreateIncidentPayload,
  IncidentDetailsServiceData,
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
    const incident = Incident.create({ ...payload, tenantId }, userId, userId);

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

    const data = await this.incidentRepo.getIncidentDetails(incidentId, tenantId);

    if (!data.incident) {
      throw new NotFoundError(`Incident with id ${incidentId.attributes.value} not found`);
    }

    return {
      incident: data.incident,
      countyDetails: data.countyDetails,
      agencyDetails: data.agencyDetails,
      commandTeamDetails: data.commandTeamDetails,
      wildfireMetadata: data.wildfireMetadata,
      perimeters: data.perimeters,
    };
  }
}
