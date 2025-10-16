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

    // Build attributes object with required fields first
    const attributes: {
      tenantId: typeof payload.tenantId;
      name: string;
      description?: string;
      incidentTypeId: typeof payload.incidentTypeId;
      incidentSubTypeId?: typeof payload.incidentSubTypeId;
      incidentStatus: typeof payload.incidentStatus;
      state: string;
      counties?: string[];
      startedAt: Date;
      endedAt?: Date;
      workspaceId?: typeof payload.workspaceId;
      incidentCommandTeam?: typeof payload.incidentCommandTeam;
      adminUnits?: string[];
      locationDescription?: string;
      geom?: typeof payload.geom;
      isPublic?: boolean;
      hasAttachments?: boolean;
      parentIncidentId?: typeof payload.parentIncidentId;
      hyperlinks?: unknown[];
    } = {
      tenantId: payload.tenantId,
      name: payload.name,
      incidentTypeId: payload.incidentTypeId,
      incidentStatus: payload.incidentStatus,
      state: payload.state,
      startedAt: payload.startedAt,
      isPublic: payload.isPublic ?? false,
      hasAttachments: payload.hasAttachments ?? false,
    };

    // Add optional fields only if defined
    if (payload.description !== undefined) attributes.description = payload.description;
    if (payload.incidentSubTypeId !== undefined)
      attributes.incidentSubTypeId = payload.incidentSubTypeId;
    if (payload.counties !== undefined) attributes.counties = payload.counties;
    if (payload.endedAt !== undefined) attributes.endedAt = payload.endedAt;
    if (payload.workspaceId !== undefined) attributes.workspaceId = payload.workspaceId;
    if (payload.incidentCommandTeam !== undefined)
      attributes.incidentCommandTeam = payload.incidentCommandTeam;
    if (payload.adminUnits !== undefined) attributes.adminUnits = payload.adminUnits;
    if (payload.locationDescription !== undefined)
      attributes.locationDescription = payload.locationDescription;
    if (payload.geom !== undefined) attributes.geom = payload.geom;
    if (payload.parentIncidentId !== undefined)
      attributes.parentIncidentId = payload.parentIncidentId;
    if (payload.hyperlinks !== undefined) attributes.hyperlinks = payload.hyperlinks;

    const incident = Incident.create(attributes, userId, userId);

    return this.incidentRepo.save(incident);
  }
}
