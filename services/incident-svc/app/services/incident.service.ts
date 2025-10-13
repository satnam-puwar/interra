import type {
  IIncidentRepository,
  IIncidentService,
  CreateIncidentPayload,
} from '@domain/interfaces';
import type { IAuthorizationService, Principal } from '@intterra/authz';
import { Incident } from '@domain/entities';
import { SERVICE_NAME } from 'service-name';

export class IncidentService implements IIncidentService {
  constructor(
    private readonly authz: IAuthorizationService,
    private readonly incidentRepo: IIncidentRepository,
  ) {}

  async createIncident(payload: CreateIncidentPayload, principal: Principal): Promise<Incident> {
    const { userId } = principal;

    await this.authz.enforceOrThrow(principal, 'incident:create', {
      kind: 'incident',
      name: payload.name,
      tenant: payload.tenantId.attributes.value,
      service: SERVICE_NAME,
      uri: `tenant/${payload.tenantId.attributes.value}/incident`,
    });

    const incident = Incident.create(
      {
        tenantId: payload.tenantId,
        name: payload.name,
        description: payload.description ?? null,
        incidentTypeId: payload.incidentTypeId,
        incidentSubTypeId: payload.incidentSubTypeId ?? null,
        incidentStatus: payload.incidentStatus,
        state: payload.state,
        counties: payload.counties ?? null,
        startedAt: payload.startedAt,
        endedAt: payload.endedAt ?? null,
        workspaceId: payload.workspaceId ?? null,
        incidentCommandTeam: payload.incidentCommandTeam ?? null,
        adminUnits: payload.adminUnits ?? null,
        locationDescription: payload.locationDescription ?? null,
        geom: payload.geom ?? null,
        isPublic: payload.isPublic ?? false,
        hasAttachments: payload.hasAttachments ?? false,
        parentIncidentId: payload.parentIncidentId ?? null,
        hyperlinks: payload.hyperlinks ?? null,
      },
      userId,
      userId,
    );

    return this.incidentRepo.save(incident);
  }
}
