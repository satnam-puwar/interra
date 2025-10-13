import { type Kysely } from 'kysely';
import type { IIncidentRepository } from '@domain/interfaces';
import { Incident } from '@domain/entities';
import type { IncidentDatabase } from '@infrastructure/database/database';
import { UUID } from '@intterra/shared-domain/value-objects';

export class PgIncidentRepo implements IIncidentRepository {
  private readonly _client: Kysely<IncidentDatabase>;

  constructor(client: Kysely<IncidentDatabase>) {
    this._client = client;
  }

  async save(incident: Incident): Promise<Incident> {
    const savedIncident = await this._client
      .insertInto('core.incidents')
      .values({
        tenantId: incident.attributes.tenantId.attributes.value,
        name: incident.attributes.name,
        description: incident.attributes.description,
        incidentTypeId: incident.attributes.incidentTypeId.attributes.value,
        incidentSubTypeId: incident.attributes.incidentSubTypeId?.attributes.value ?? null,
        incidentStatus: incident.attributes.incidentStatus.attributes.value,
        state: incident.attributes.state,
        counties: incident.attributes.counties,
        startedAt: incident.attributes.startedAt,
        endedAt: incident.attributes.endedAt,
        workspaceId: incident.attributes.workspaceId?.attributes.value ?? null,
        incidentCommandTeam: incident.attributes.incidentCommandTeam?.attributes.value ?? null,
        adminUnits: incident.attributes.adminUnits,
        locationDescription: incident.attributes.locationDescription,
        geom: incident.attributes.geom,
        isPublic: incident.attributes.isPublic,
        hasAttachments: incident.attributes.hasAttachments,
        parentIncidentId: incident.attributes.parentIncidentId?.attributes.value ?? null,
        hyperlinks: incident.attributes.hyperlinks,
        createdBy: incident.createdBy.attributes.value,
        updatedBy: incident.createdBy.attributes.value,
      })
      .returningAll()
      .executeTakeFirstOrThrow();

    return new Incident(
      {
        tenantId: new UUID(savedIncident.tenantId),
        name: savedIncident.name,
        description: savedIncident.description,
        incidentTypeId: new UUID(savedIncident.incidentTypeId),
        incidentSubTypeId:
          savedIncident.incidentSubTypeId != null
            ? new UUID(savedIncident.incidentSubTypeId)
            : null,
        incidentStatus: new UUID(savedIncident.incidentStatus),
        state: savedIncident.state,
        counties: savedIncident.counties,
        startedAt: savedIncident.startedAt,
        endedAt: savedIncident.endedAt,
        workspaceId: savedIncident.workspaceId != null ? new UUID(savedIncident.workspaceId) : null,
        incidentCommandTeam:
          savedIncident.incidentCommandTeam != null
            ? new UUID(savedIncident.incidentCommandTeam)
            : null,
        adminUnits: savedIncident.adminUnits,
        locationDescription: savedIncident.locationDescription,
        geom: savedIncident.geom,
        isPublic: savedIncident.isPublic,
        hasAttachments: savedIncident.hasAttachments,
        parentIncidentId:
          savedIncident.parentIncidentId != null ? new UUID(savedIncident.parentIncidentId) : null,
        hyperlinks: savedIncident.hyperlinks,
      },
      {
        id: new UUID(savedIncident.id),
        createdAt: savedIncident.createdAt,
        updatedAt: savedIncident.updatedAt,
        createdBy: new UUID(savedIncident.createdBy),
        updatedBy: new UUID(savedIncident.updatedBy),
      },
    );
  }
}
