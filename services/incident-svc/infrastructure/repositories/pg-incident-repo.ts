import { type Kysely, sql } from 'kysely';
import type { IIncidentRepository } from '@domain/interfaces';
import { Incident, type IncidentAttributes } from '@domain/entities';
import type { IncidentDatabase } from '@infrastructure/database/database';
import { UUID } from '@intterra/shared-domain/value-objects';
import type { Point } from 'geojson';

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
        incidentSubTypeId: incident.attributes.incidentSubTypeId?.attributes.value,
        incidentStatus: incident.attributes.incidentStatus.attributes.value,
        state: incident.attributes.state,
        counties: incident.attributes.counties,
        startedAt: incident.attributes.startedAt,
        endedAt: incident.attributes.endedAt,
        workspaceId: incident.attributes.workspaceId?.attributes.value,
        incidentCommandTeam: incident.attributes.incidentCommandTeam?.attributes.value,
        adminUnits: incident.attributes.adminUnits,
        locationDescription: incident.attributes.locationDescription,
        geom: incident.attributes.geom,
        isPublic: incident.attributes.isPublic,
        hasAttachments: incident.attributes.hasAttachments,
        parentIncidentId: incident.attributes.parentIncidentId?.attributes.value,
        hyperlinks: incident.attributes.hyperlinks
          ? sql`ARRAY[${sql.join(incident.attributes.hyperlinks.map(link => sql`${JSON.stringify(link)}::jsonb`))}]`
          : null,
        createdBy: incident.createdBy.attributes.value,
        updatedBy: incident.createdBy.attributes.value,
      })
      .returningAll()
      .executeTakeFirstOrThrow();

    // Build incident attributes with required fields first
    const attributes: IncidentAttributes = {
      tenantId: new UUID(savedIncident.tenantId),
      name: savedIncident.name,
      incidentTypeId: new UUID(savedIncident.incidentTypeId),
      incidentStatus: new UUID(savedIncident.incidentStatus),
      state: savedIncident.state,
      startedAt: savedIncident.startedAt,
      isPublic: savedIncident.isPublic,
      hasAttachments: savedIncident.hasAttachments,
    };

    // Add optional fields only if defined
    if (savedIncident.description != null) attributes.description = savedIncident.description;
    if (savedIncident.incidentSubTypeId != null)
      attributes.incidentSubTypeId = new UUID(savedIncident.incidentSubTypeId);
    if (savedIncident.counties != null) attributes.counties = savedIncident.counties;
    if (savedIncident.endedAt != null) attributes.endedAt = savedIncident.endedAt;
    if (savedIncident.workspaceId != null)
      attributes.workspaceId = new UUID(savedIncident.workspaceId);
    if (savedIncident.incidentCommandTeam != null)
      attributes.incidentCommandTeam = new UUID(savedIncident.incidentCommandTeam);
    if (savedIncident.adminUnits != null) attributes.adminUnits = savedIncident.adminUnits;
    if (savedIncident.locationDescription != null)
      attributes.locationDescription = savedIncident.locationDescription;
    if (savedIncident.geom != null) attributes.geom = savedIncident.geom;
    if (savedIncident.parentIncidentId != null)
      attributes.parentIncidentId = new UUID(savedIncident.parentIncidentId);
    if (savedIncident.hyperlinks != null) attributes.hyperlinks = savedIncident.hyperlinks;

    return new Incident(attributes, {
      id: new UUID(savedIncident.id),
      createdAt: savedIncident.createdAt,
      updatedAt: savedIncident.updatedAt,
      createdBy: new UUID(savedIncident.createdBy),
      updatedBy: new UUID(savedIncident.updatedBy),
    });
  }

  async update(incident: Incident): Promise<Incident> {
    console.log('Updating incident in repo:', incident);
    const updatedIncident = await this._client
      .updateTable('core.incidents')
      .set({
        name: incident.attributes.name,
        description: incident.attributes.description,
        incidentTypeId: incident.attributes.incidentTypeId.attributes.value,
        incidentSubTypeId: incident.attributes.incidentSubTypeId?.attributes.value,
        incidentStatus: incident.attributes.incidentStatus.attributes.value,
        state: incident.attributes.state,
        counties: incident.attributes.counties,
        startedAt: incident.attributes.startedAt,
        endedAt: incident.attributes.endedAt,
        workspaceId: incident.attributes.workspaceId?.attributes.value,
        incidentCommandTeam: incident.attributes.incidentCommandTeam?.attributes.value,
        adminUnits: incident.attributes.adminUnits,
        locationDescription: incident.attributes.locationDescription,
        geom: incident.attributes.geom,
        isPublic: incident.attributes.isPublic,
        hasAttachments: incident.attributes.hasAttachments,
        parentIncidentId: incident.attributes.parentIncidentId?.attributes.value,
        hyperlinks: incident.attributes.hyperlinks
          ? sql`ARRAY[${sql.join(incident.attributes.hyperlinks.map(link => sql`${JSON.stringify(link)}::jsonb`))}]`
          : null,
        updatedBy: incident.updatedBy.attributes.value,
      })
      .where('id', '=', incident.id.attributes.value)
      .where('tenantId', '=', incident.attributes.tenantId.attributes.value)
      .returning([
        'id',
        'tenantId',
        'name',
        'description',
        'incidentTypeId',
        'incidentSubTypeId',
        'incidentStatus',
        'state',
        'counties',
        'startedAt',
        'endedAt',
        'workspaceId',
        'incidentCommandTeam',
        'adminUnits',
        'locationDescription',
        'isPublic',
        'hasAttachments',
        'parentIncidentId',
        'hyperlinks',
        'createdAt',
        'updatedAt',
        'createdBy',
        'updatedBy',
        sql<Point | null>`ST_AsGeoJSON(geom)::json`.as('geom'),
      ])
      .executeTakeFirstOrThrow();

    // Build incident attributes with required fields first
    const attributes: IncidentAttributes = {
      tenantId: new UUID(updatedIncident.tenantId),
      name: updatedIncident.name,
      incidentTypeId: new UUID(updatedIncident.incidentTypeId),
      incidentStatus: new UUID(updatedIncident.incidentStatus),
      state: updatedIncident.state,
      startedAt: updatedIncident.startedAt,
      isPublic: updatedIncident.isPublic,
      hasAttachments: updatedIncident.hasAttachments,
    };

    // Add optional fields only if defined
    if (updatedIncident.description != null) attributes.description = updatedIncident.description;
    if (updatedIncident.incidentSubTypeId != null)
      attributes.incidentSubTypeId = new UUID(updatedIncident.incidentSubTypeId);
    if (updatedIncident.counties != null) attributes.counties = updatedIncident.counties;
    if (updatedIncident.endedAt != null) attributes.endedAt = updatedIncident.endedAt;
    if (updatedIncident.workspaceId != null)
      attributes.workspaceId = new UUID(updatedIncident.workspaceId);
    if (updatedIncident.incidentCommandTeam != null)
      attributes.incidentCommandTeam = new UUID(updatedIncident.incidentCommandTeam);
    if (updatedIncident.adminUnits != null) attributes.adminUnits = updatedIncident.adminUnits;
    if (updatedIncident.locationDescription != null)
      attributes.locationDescription = updatedIncident.locationDescription;
    if (updatedIncident.geom != null) attributes.geom = updatedIncident.geom;
    if (updatedIncident.parentIncidentId != null)
      attributes.parentIncidentId = new UUID(updatedIncident.parentIncidentId);
    if (updatedIncident.hyperlinks != null) attributes.hyperlinks = updatedIncident.hyperlinks;

    return new Incident(attributes, {
      id: new UUID(updatedIncident.id),
      createdAt: updatedIncident.createdAt,
      updatedAt: updatedIncident.updatedAt,
      createdBy: new UUID(updatedIncident.createdBy),
      updatedBy: new UUID(updatedIncident.updatedBy),
    });
  }

  async getById(incidentId: UUID, tenantId: UUID): Promise<Incident | null> {
    const incidentRow = await this._client
      .selectFrom('core.incidents')
      .select([
        'id',
        'tenantId',
        'name',
        'description',
        'incidentTypeId',
        'incidentSubTypeId',
        'incidentStatus',
        'state',
        'counties',
        'startedAt',
        'endedAt',
        'workspaceId',
        'incidentCommandTeam',
        'adminUnits',
        'locationDescription',
        'isPublic',
        'hasAttachments',
        'parentIncidentId',
        'hyperlinks',
        'createdAt',
        'updatedAt',
        'createdBy',
        'updatedBy',
        sql<Point | null>`ST_AsGeoJSON(geom)::json`.as('geom'),
      ])
      .where('id', '=', incidentId.attributes.value)
      .where('tenantId', '=', tenantId.attributes.value)
      .executeTakeFirst();

    if (!incidentRow) {
      return null;
    }

    const incidentAttributes: IncidentAttributes = {
      tenantId: new UUID(incidentRow.tenantId),
      name: incidentRow.name,
      incidentTypeId: new UUID(incidentRow.incidentTypeId),
      incidentStatus: new UUID(incidentRow.incidentStatus),
      state: incidentRow.state,
      startedAt: incidentRow.startedAt,
      isPublic: incidentRow.isPublic,
      hasAttachments: incidentRow.hasAttachments,
    };

    if (incidentRow.description != null) incidentAttributes.description = incidentRow.description;
    if (incidentRow.incidentSubTypeId != null)
      incidentAttributes.incidentSubTypeId = new UUID(incidentRow.incidentSubTypeId);
    if (incidentRow.counties != null) incidentAttributes.counties = incidentRow.counties;
    if (incidentRow.endedAt != null) incidentAttributes.endedAt = incidentRow.endedAt;
    if (incidentRow.workspaceId != null)
      incidentAttributes.workspaceId = new UUID(incidentRow.workspaceId);
    if (incidentRow.incidentCommandTeam != null)
      incidentAttributes.incidentCommandTeam = new UUID(incidentRow.incidentCommandTeam);
    if (incidentRow.adminUnits != null) incidentAttributes.adminUnits = incidentRow.adminUnits;
    if (incidentRow.locationDescription != null)
      incidentAttributes.locationDescription = incidentRow.locationDescription;
    if (incidentRow.geom != null) incidentAttributes.geom = incidentRow.geom;
    if (incidentRow.parentIncidentId != null)
      incidentAttributes.parentIncidentId = new UUID(incidentRow.parentIncidentId);
    if (incidentRow.hyperlinks != null) incidentAttributes.hyperlinks = incidentRow.hyperlinks;

    return new Incident(incidentAttributes, {
      id: new UUID(incidentRow.id),
      createdAt: incidentRow.createdAt,
      updatedAt: incidentRow.updatedAt,
      createdBy: new UUID(incidentRow.createdBy),
      updatedBy: new UUID(incidentRow.updatedBy),
    });
  }
}
