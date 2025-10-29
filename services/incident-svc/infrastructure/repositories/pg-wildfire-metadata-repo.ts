import { type Kysely } from 'kysely';
import type { IWildfireMetadataRepository } from '@domain/interfaces';
import { WildfireMetadata, type WildfireMetadataAttributes } from '@domain/entities';
import type { IncidentDatabase } from '@infrastructure/database/database';
import { UUID } from '@intterra/shared-domain/value-objects';

export class PgWildfireMetadataRepo implements IWildfireMetadataRepository {
  private readonly _client: Kysely<IncidentDatabase>;

  constructor(client: Kysely<IncidentDatabase>) {
    this._client = client;
  }

  async getByIncidentId(incidentId: UUID, tenantId: UUID): Promise<WildfireMetadata | null> {
    const wildfireRow = await this._client
      .selectFrom('core.incident_metadata_wildfire')
      .selectAll()
      .where('incidentId', '=', incidentId.attributes.value)
      .where('tenantId', '=', tenantId.attributes.value)
      .where('deletedAt', 'is', null)
      .executeTakeFirst();

    if (!wildfireRow) {
      return null;
    }

    const attributes: WildfireMetadataAttributes = {
      tenantId: new UUID(wildfireRow.tenantId),
      incidentId: new UUID(wildfireRow.incidentId ?? ''),
      cause: wildfireRow.cause != null ? new UUID(wildfireRow.cause) : undefined,
      acresBurned: wildfireRow.acresBurned ?? undefined,
      fuelType: wildfireRow.fuelType ?? undefined,
      containmentPercentage: Number(wildfireRow.containmentPercentage),
      expectedFullContainmentDate: wildfireRow.expectedFullContainmentDate ?? undefined,
    };

    return new WildfireMetadata(attributes, {
      id: new UUID(wildfireRow.id),
      createdAt: wildfireRow.createdAt,
      updatedAt: wildfireRow.updatedAt,
      createdBy: new UUID(wildfireRow.createdBy),
      updatedBy: new UUID(wildfireRow.updatedBy),
    });
  }
}
