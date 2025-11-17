import { type Kysely, type RawBuilder, sql } from 'kysely';
import type { IIncidentRepository, IncidentListRepoQuery, IncidentListRepoResponse } from '@domain/interfaces';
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
    // Use upsert (INSERT ... ON CONFLICT) for a single operation
    const savedIncident = await this._client
      .insertInto('core.incidents')
      .values({
        id: incident.id.attributes.value,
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
        updatedBy: incident.updatedBy.attributes.value,
      })
      .onConflict(oc => {
        // Build update object dynamically - only include defined fields
        const updates: {
          updatedBy: string;
          updatedAt: Date;
          [key: string]: string | Date | Point | string[] | boolean | RawBuilder<unknown> | null | undefined;
        } = {
          updatedBy: incident.updatedBy.attributes.value,
          updatedAt: incident.updatedAt,
        };

        // Only add fields that are defined (skip undefined to preserve existing values)
        if (incident.attributes.name !== undefined) updates.name = incident.attributes.name;
        if (incident.attributes.description !== undefined) updates.description = incident.attributes.description;
        if (incident.attributes.incidentTypeId !== undefined)
          updates.incidentTypeId = incident.attributes.incidentTypeId.attributes.value;
        if (incident.attributes.incidentSubTypeId !== undefined)
          updates.incidentSubTypeId = incident.attributes.incidentSubTypeId?.attributes.value;
        if (incident.attributes.incidentStatus !== undefined)
          updates.incidentStatus = incident.attributes.incidentStatus.attributes.value;
        if (incident.attributes.state !== undefined) updates.state = incident.attributes.state;
        if (incident.attributes.counties !== undefined) updates.counties = incident.attributes.counties;
        if (incident.attributes.startedAt !== undefined) updates.startedAt = incident.attributes.startedAt;
        if (incident.attributes.endedAt !== undefined) updates.endedAt = incident.attributes.endedAt;
        if (incident.attributes.workspaceId !== undefined)
          updates.workspaceId = incident.attributes.workspaceId?.attributes.value;
        if (incident.attributes.incidentCommandTeam !== undefined)
          updates.incidentCommandTeam = incident.attributes.incidentCommandTeam?.attributes.value;
        if (incident.attributes.adminUnits !== undefined) updates.adminUnits = incident.attributes.adminUnits;
        if (incident.attributes.locationDescription !== undefined)
          updates.locationDescription = incident.attributes.locationDescription;
        if (incident.attributes.geom !== undefined) updates.geom = incident.attributes.geom;
        if (incident.attributes.isPublic !== undefined) updates.isPublic = incident.attributes.isPublic;
        if (incident.attributes.hasAttachments !== undefined)
          updates.hasAttachments = incident.attributes.hasAttachments;
        if (incident.attributes.parentIncidentId !== undefined)
          updates.parentIncidentId = incident.attributes.parentIncidentId?.attributes.value;
        if (incident.attributes.hyperlinks !== undefined) {
          updates.hyperlinks =
            incident.attributes.hyperlinks.length > 0
              ? sql`ARRAY[${sql.join(incident.attributes.hyperlinks.map(link => sql`${JSON.stringify(link)}::jsonb`))}]`
              : null;
        }

        return oc
          .column('id')
          .doUpdateSet(updates)
          .where('core.incidents.tenantId', '=', incident.attributes.tenantId.attributes.value);
      })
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
        sql<Point | null>`ST_AsGeoJSON(geom::geometry)::json`.as('geom'),
      ])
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
    if (savedIncident.workspaceId != null) attributes.workspaceId = new UUID(savedIncident.workspaceId);
    if (savedIncident.incidentCommandTeam != null)
      attributes.incidentCommandTeam = new UUID(savedIncident.incidentCommandTeam);
    if (savedIncident.adminUnits != null) attributes.adminUnits = savedIncident.adminUnits;
    if (savedIncident.locationDescription != null) attributes.locationDescription = savedIncident.locationDescription;
    if (savedIncident.geom != null) attributes.geom = savedIncident.geom;
    if (savedIncident.parentIncidentId != null) attributes.parentIncidentId = new UUID(savedIncident.parentIncidentId);
    if (savedIncident.hyperlinks != null) attributes.hyperlinks = savedIncident.hyperlinks;

    return new Incident(attributes, {
      id: new UUID(savedIncident.id),
      createdAt: savedIncident.createdAt,
      updatedAt: savedIncident.updatedAt,
      createdBy: new UUID(savedIncident.createdBy),
      updatedBy: new UUID(savedIncident.updatedBy),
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
        sql<Point | null>`ST_AsGeoJSON(geom::geometry)::json`.as('geom'),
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
    if (incidentRow.workspaceId != null) incidentAttributes.workspaceId = new UUID(incidentRow.workspaceId);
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

  async getIncidentList(query: IncidentListRepoQuery): Promise<IncidentListRepoResponse> {
    const { tenantId, filters = {}, sort, pagination = { page: 1, limit: 20 } } = query;
    const offset = (pagination.page - 1) * pagination.limit;

    // Build base query with tenant isolation
    let baseQuery = this._client
      .selectFrom('core.incidents')
      .where('core.incidents.tenantId', '=', tenantId.attributes.value);

    // Apply incident status filter (multi-select)
    if (filters.incidentStatus && filters.incidentStatus.length > 0) {
      baseQuery = baseQuery.where('core.incidents.incidentStatus', 'in', filters.incidentStatus);
    }

    // Apply incident type filter (multi-select)
    if (filters.incidentTypeId && filters.incidentTypeId.length > 0) {
      baseQuery = baseQuery.where('core.incidents.incidentTypeId', 'in', filters.incidentTypeId);
    }

    // Apply agency filter (multi-select using EXISTS subquery)
    if (filters.agencyIds && filters.agencyIds.length > 0) {
      baseQuery = baseQuery.where(eb =>
        eb.exists(
          eb
            .selectFrom('core.incident_agencies')
            .select('core.incident_agencies.incidentId')
            .whereRef('core.incident_agencies.incidentId', '=', 'core.incidents.id')
            .where('core.incident_agencies.agencyId', 'in', filters.agencyIds!),
        ),
      );
    }

    // Apply isPublic filter
    if (filters.isPublic !== undefined) {
      baseQuery = baseQuery.where('core.incidents.isPublic', '=', filters.isPublic);
    }

    // Apply start date filter (incidents starting on or after this date)
    if (filters.startDate) {
      baseQuery = baseQuery.where('core.incidents.startedAt', '>=', filters.startDate);
    }

    // Apply search filter (search in name, description, locationDescription)
    const searchText = filters.search?.trim();
    if (searchText !== undefined && searchText !== null && searchText.length > 0) {
      const searchTerm = `%${searchText}%`;
      baseQuery = baseQuery.where(eb =>
        eb.or([
          eb('core.incidents.name', 'ilike', searchTerm),
          eb('core.incidents.description', 'ilike', searchTerm),
          eb('core.incidents.locationDescription', 'ilike', searchTerm),
        ]),
      );
    }

    // Get total count before pagination
    const totalResult = await baseQuery.select(({ fn }) => [fn.countAll().as('total')]).executeTakeFirst();

    const total = Number(totalResult?.total ?? 0);

    // Apply sorting
    if (sort) {
      const sortColumn = PgIncidentRepo.mapSortField(sort.field);
      baseQuery = baseQuery.orderBy(sql.ref(sortColumn), sort.direction);
    } else {
      // Default sort by startedAt descending (most recent first)
      baseQuery = baseQuery.orderBy('core.incidents.startedAt', 'desc');
    }

    // Apply pagination and select fields (no joins - status/type/agencies will be fetched in service layer)
    const incidents = await baseQuery
      .select([
        'core.incidents.id',
        'core.incidents.tenantId',
        'core.incidents.name',
        'core.incidents.description',
        'core.incidents.incidentTypeId',
        'core.incidents.incidentSubTypeId',
        'core.incidents.incidentStatus',
        'core.incidents.state',
        'core.incidents.counties',
        'core.incidents.startedAt',
        'core.incidents.endedAt',
        'core.incidents.workspaceId',
        'core.incidents.incidentCommandTeam',
        'core.incidents.adminUnits',
        'core.incidents.locationDescription',
        'core.incidents.isPublic',
        'core.incidents.hasAttachments',
        'core.incidents.parentIncidentId',
        'core.incidents.hyperlinks',
        sql<Point | null>`ST_AsGeoJSON("core"."incidents"."geom")::json`.as('geom'),
        'core.incidents.createdAt',
        'core.incidents.updatedAt',
        'core.incidents.createdBy',
        'core.incidents.updatedBy',
      ])
      .limit(pagination.limit)
      .offset(offset)
      .execute();

    // Map to Incident entities (status, type, and agencies will be fetched in service layer)
    const incidentEntities = incidents.map(incident => {
      // Build incident attributes with required fields
      const attributes: IncidentAttributes = {
        tenantId: new UUID(incident.tenantId),
        name: incident.name,
        incidentTypeId: new UUID(incident.incidentTypeId),
        incidentStatus: new UUID(incident.incidentStatus),
        state: incident.state,
        startedAt: incident.startedAt,
        isPublic: incident.isPublic,
        hasAttachments: incident.hasAttachments,
      };

      // Add optional fields only if defined
      if (incident.description != null) attributes.description = incident.description;
      if (incident.incidentSubTypeId != null) attributes.incidentSubTypeId = new UUID(incident.incidentSubTypeId);
      if (incident.counties != null) attributes.counties = incident.counties;
      if (incident.endedAt != null) attributes.endedAt = incident.endedAt;
      if (incident.workspaceId != null) attributes.workspaceId = new UUID(incident.workspaceId);
      if (incident.incidentCommandTeam != null) attributes.incidentCommandTeam = new UUID(incident.incidentCommandTeam);
      if (incident.adminUnits != null) attributes.adminUnits = incident.adminUnits;
      if (incident.locationDescription != null) attributes.locationDescription = incident.locationDescription;
      if (incident.geom != null) attributes.geom = incident.geom;
      if (incident.parentIncidentId != null) attributes.parentIncidentId = new UUID(incident.parentIncidentId);
      if (incident.hyperlinks != null) attributes.hyperlinks = incident.hyperlinks;

      return new Incident(attributes, {
        id: new UUID(incident.id),
        createdAt: incident.createdAt,
        updatedAt: incident.updatedAt,
        createdBy: new UUID(incident.createdBy),
        updatedBy: new UUID(incident.updatedBy),
      });
    });

    return {
      incidents: incidentEntities,
      pagination: {
        total,
        page: pagination.page,
        limit: pagination.limit,
      },
    };
  }

  async replaceIncidentCounties(incidentId: UUID, countyIds: UUID[], tenantId: UUID, userId: UUID): Promise<void> {
    await this._client.transaction().execute(async trx => {
      // Remove existing counties
      await trx
        .deleteFrom('core.incident_counties')
        .where('incidentId', '=', incidentId.attributes.value)
        .where('tenantId', '=', tenantId.attributes.value)
        .execute();

      // Add new counties
      if (countyIds.length > 0) {
        await trx
          .insertInto('core.incident_counties')
          .values(
            countyIds.map(countyId => ({
              tenantId: tenantId.attributes.value,
              incidentId: incidentId.attributes.value,
              countyId: countyId.attributes.value,
              createdBy: userId.attributes.value,
              updatedBy: userId.attributes.value,
            })),
          )
          .execute();
      }
    });
  }

  async replaceIncidentAgencies(incidentId: UUID, agencyIds: UUID[], tenantId: UUID, userId: UUID): Promise<void> {
    await this._client.transaction().execute(async trx => {
      // Remove existing agencies
      await trx
        .deleteFrom('core.incident_agencies')
        .where('incidentId', '=', incidentId.attributes.value)
        .where('tenantId', '=', tenantId.attributes.value)
        .execute();

      // Add new agencies
      if (agencyIds.length > 0) {
        await trx
          .insertInto('core.incident_agencies')
          .values(
            agencyIds.map(agencyId => ({
              tenantId: tenantId.attributes.value,
              incidentId: incidentId.attributes.value,
              agencyId: agencyId.attributes.value,
              createdBy: userId.attributes.value,
              updatedBy: userId.attributes.value,
            })),
          )
          .execute();
      }
    });
  }

  private static mapSortField(field: string): string {
    const fieldMap: Record<string, string> = {
      name: 'core.incidents.name',
      startedAt: 'core.incidents.startedAt',
      endedAt: 'core.incidents.endedAt',
      createdAt: 'core.incidents.createdAt',
      updatedAt: 'core.incidents.updatedAt',
      incidentStatus: 'core.incidents.incidentStatus',
    };
    return fieldMap[field] ?? 'core.incidents.startedAt';
  }
}
