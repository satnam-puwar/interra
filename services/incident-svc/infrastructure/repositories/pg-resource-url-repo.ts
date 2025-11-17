import { type Kysely } from 'kysely';
import type { IResourceUrlRepository } from '@domain/interfaces';
import { ResourceUrl, type ResourceUrlAttributes } from '@domain/entities';
import type { IncidentDatabase } from '@infrastructure/database/database';
import { UUID } from '@intterra/shared-domain/value-objects';

export class PgResourceUrlRepo implements IResourceUrlRepository {
  private readonly _client: Kysely<IncidentDatabase>;

  constructor(client: Kysely<IncidentDatabase>) {
    this._client = client;
  }

  async save(resourceUrl: ResourceUrl): Promise<ResourceUrl> {
    const savedResourceUrl = await this._client
      .insertInto('core.resource_url')
      .values({
        incidentId: resourceUrl.attributes.incidentId.attributes.value,
        name: resourceUrl.attributes.name,
        link: resourceUrl.attributes.link,
        createdBy: resourceUrl.createdBy.attributes.value,
        updatedBy: resourceUrl.createdBy.attributes.value,
      })
      .returningAll()
      .executeTakeFirstOrThrow();

    const attributes: ResourceUrlAttributes = {
      incidentId: new UUID(savedResourceUrl.incidentId),
      name: savedResourceUrl.name,
      link: savedResourceUrl.link,
    };

    return new ResourceUrl(attributes, {
      id: new UUID(savedResourceUrl.id),
      createdAt: savedResourceUrl.createdAt,
      updatedAt: savedResourceUrl.updatedAt,
      createdBy: new UUID(savedResourceUrl.createdBy),
      updatedBy: new UUID(savedResourceUrl.updatedBy),
    });
  }

  async getByIncidentId(incidentId: UUID, _tenantId?: UUID): Promise<ResourceUrl[]> {
    const resourceUrls = await this._client
      .selectFrom('core.resource_url')
      .selectAll()
      .where('incidentId', '=', incidentId.attributes.value)
      .where('deletedAt', 'is', null)
      .execute();

    return resourceUrls.map(row => {
      const attributes: ResourceUrlAttributes = {
        incidentId: new UUID(row.incidentId),
        name: row.name,
        link: row.link,
      };

      return new ResourceUrl(attributes, {
        id: new UUID(row.id),
        createdAt: row.createdAt,
        updatedAt: row.updatedAt,
        createdBy: new UUID(row.createdBy),
        updatedBy: new UUID(row.updatedBy),
      });
    });
  }

  async deleteByIncidentId(incidentId: UUID, _tenantId?: UUID): Promise<void> {
    await this._client.deleteFrom('core.resource_url').where('incidentId', '=', incidentId.attributes.value).execute();
  }

  async replaceIncidentResourceUrls(
    incidentId: UUID,
    resourceUrls: Array<{ name: string; link: string }>,
    userId: UUID,
  ): Promise<void> {
    // Delete existing resource URLs
    await this._client.transaction().execute(async trx => {
      // Delete existing resource URLs
      await trx.deleteFrom('core.resource_url').where('incidentId', '=', incidentId.attributes.value).execute();

      // Add new resource URLs
      if (resourceUrls.length > 0) {
        await trx
          .insertInto('core.resource_url')
          .values(
            resourceUrls.map(url => ({
              incidentId: incidentId.attributes.value,
              name: url.name,
              link: url.link,
              createdBy: userId.attributes.value,
              updatedBy: userId.attributes.value,
            })),
          )
          .execute();
      }
    });
  }
}
