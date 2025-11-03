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

  // Unified save method (handles both insert and update)
  async save(wildfireMetadata: WildfireMetadata): Promise<WildfireMetadata> {
    const upserted = await this._client
      .insertInto('core.incident_metadata_wildfire')
      .values({
        id: wildfireMetadata.id?.attributes.value,
        tenantId: wildfireMetadata.attributes.tenantId.attributes.value,
        incidentId: wildfireMetadata.attributes.incidentId.attributes.value,
        cause: wildfireMetadata.attributes.cause?.attributes.value,
        acresBurned: wildfireMetadata.attributes.acresBurned,
        fuelType: wildfireMetadata.attributes.fuelType,
        containmentPercentage: wildfireMetadata.attributes.containmentPercentage,
        expectedFullContainmentDate: wildfireMetadata.attributes.expectedFullContainmentDate,
        controlDate: wildfireMetadata.attributes.controlDate,
        createdBy: wildfireMetadata.createdBy.attributes.value,
        updatedBy: wildfireMetadata.updatedBy.attributes.value,
      })
      .onConflict(oc =>
        oc.column('id').doUpdateSet({
          cause: wildfireMetadata.attributes.cause?.attributes.value,
          acresBurned: wildfireMetadata.attributes.acresBurned,
          fuelType: wildfireMetadata.attributes.fuelType,
          containmentPercentage: wildfireMetadata.attributes.containmentPercentage,
          expectedFullContainmentDate: wildfireMetadata.attributes.expectedFullContainmentDate,
          controlDate: wildfireMetadata.attributes.controlDate,
          updatedBy: wildfireMetadata.updatedBy.attributes.value,
          updatedAt: new Date(),
        }),
      )
      .returningAll()
      .executeTakeFirstOrThrow();

    const attributes: WildfireMetadataAttributes = {
      tenantId: new UUID(upserted.tenantId),
      incidentId: new UUID(upserted.incidentId ?? ''),
      cause: upserted.cause != null ? new UUID(upserted.cause) : undefined,
      acresBurned: upserted.acresBurned ?? undefined,
      fuelType: upserted.fuelType ?? undefined,
      containmentPercentage: Number(upserted.containmentPercentage),
      expectedFullContainmentDate: upserted.expectedFullContainmentDate ?? undefined,
      controlDate: upserted.controlDate ?? undefined,
    };

    return new WildfireMetadata(attributes, {
      id: new UUID(upserted.id),
      createdAt: upserted.createdAt,
      updatedAt: upserted.updatedAt,
      createdBy: new UUID(upserted.createdBy),
      updatedBy: new UUID(upserted.updatedBy),
    });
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
      controlDate: wildfireRow.controlDate ?? undefined,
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
