import { type Kysely } from 'kysely';
import type {
  IIncidentRepository,
  IncidentDetailsData,
  CountyDetails,
  AgencyDetails,
  CommandTeamDetails,
  WildfireMetadata,
  Perimeter,
} from '@domain/interfaces';
import { Incident, type IncidentAttributes } from '@domain/entities';
import type { IncidentDatabase } from '@infrastructure/database/database';
import { UUID } from '@intterra/shared-domain/value-objects';
import { NotFoundError } from '@intterra/errors';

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
        hyperlinks: incident.attributes.hyperlinks,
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

  async getIncidentDetails(incidentId: UUID, tenantId: UUID): Promise<IncidentDetailsData> {
    // Fetch the main incident
    const incidentRow = await this._client
      .selectFrom('core.incidents')
      .selectAll()
      .where('id', '=', incidentId.attributes.value)
      .where('tenantId', '=', tenantId.attributes.value)
      .executeTakeFirst();

    if (!incidentRow) {
      throw new NotFoundError(`Incident with id ${incidentId.attributes.value} not found`);
    }

    // Build incident entity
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

    const incident = new Incident(incidentAttributes, {
      id: new UUID(incidentRow.id),
      createdAt: incidentRow.createdAt,
      updatedAt: incidentRow.updatedAt,
      createdBy: new UUID(incidentRow.createdBy),
      updatedBy: new UUID(incidentRow.updatedBy),
    });

    // Fetch county details
    const countyDetails: CountyDetails[] = await this._client
      .selectFrom('core.incident_counties as ic')
      .innerJoin('lookup.counties as c', 'c.id', 'ic.countyId')
      .select(['c.id', 'c.name', 'c.stateId'])
      .where('ic.incidentId', '=', incidentId.attributes.value)
      .where('ic.tenantId', '=', tenantId.attributes.value)
      .execute();

    // Fetch agency details
    const agencyDetails: AgencyDetails[] = await this._client
      .selectFrom('core.incident_agencies as ia')
      .innerJoin('core.agencies as a', 'a.id', 'ia.agencyId')
      .select(['a.id', 'a.name', 'a.tenantId'])
      .where('ia.incidentId', '=', incidentId.attributes.value)
      .where('ia.tenantId', '=', tenantId.attributes.value)
      .execute();

    // Fetch command team details
    let commandTeamDetails: CommandTeamDetails | null = null;
    if (incidentRow.incidentCommandTeam != null && incidentRow.incidentCommandTeam !== '') {
      const commandTeam = await this._client
        .selectFrom('core.command_teams')
        .select(['id', 'name', 'description', 'tenantId'])
        .where('id', '=', incidentRow.incidentCommandTeam)
        .where('tenantId', '=', tenantId.attributes.value)
        .executeTakeFirst();

      if (commandTeam) {
        commandTeamDetails = {
          id: commandTeam.id,
          name: commandTeam.name,
          description: commandTeam.description,
          tenantId: commandTeam.tenantId,
        };
      }
    }

    // Fetch wildfire metadata
    let wildfireMetadata: WildfireMetadata | null = null;
    const wildfireRow = await this._client
      .selectFrom('core.incident_metadata_wildfire')
      .selectAll()
      .where('incidentId', '=', incidentId.attributes.value)
      .where('tenantId', '=', tenantId.attributes.value)
      .executeTakeFirst();

    if (wildfireRow) {
      wildfireMetadata = {
        id: wildfireRow.id,
        incidentId: wildfireRow.incidentId ?? '',
        cause: wildfireRow.cause,
        acresBurned: wildfireRow.acresBurned,
        fuelType: wildfireRow.fuelType,
        containmentPercentage: wildfireRow.containmentPercentage,
        expectedFullContainmentDate: wildfireRow.expectedFullContainmentDate,
        createdAt: wildfireRow.createdAt,
        updatedAt: wildfireRow.updatedAt,
      };
    }

    // Fetch perimeters
    const perimeterRows = await this._client
      .selectFrom('core.incident_perimeters')
      .selectAll()
      .where('incidentId', '=', incidentId.attributes.value)
      .where('tenantId', '=', tenantId.attributes.value)
      .execute();

    const perimeters: Perimeter[] = perimeterRows.map(row => ({
      id: row.id,
      incidentId: row.incidentId ?? '',
      active: row.active,
      affectedArea: row.affectedArea,
      affectedAreaUnitOfMeasure: row.affectedAreaUnitOfMeasure,
      geom: row.geom,
      createdAt: row.createdAt,
      updatedAt: row.updatedAt,
    }));

    return {
      incident,
      countyDetails,
      agencyDetails,
      commandTeamDetails,
      wildfireMetadata,
      perimeters,
    };
  }
}
