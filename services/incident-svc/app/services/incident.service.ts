import type {
  IIncidentRepository,
  IIncidentService,
  CreateIncidentPayload,
} from '@domain/interfaces';
import type { IAuthorizationService, Principal } from '@intterra/authz';
import { Incident } from '@domain/entities';
import { SERVICE_NAME } from 'service-name';
import type { UUID } from '@intterra/shared-domain/value-objects';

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
}
