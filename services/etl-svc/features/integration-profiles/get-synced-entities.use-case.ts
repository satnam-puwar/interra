import type { Ctx } from '@intterra/event-log';
import type { Handler, KeyedUseCase } from '@intterra/mediator';
import { UUID } from '@intterra/shared-domain/value-objects';
import { NotFoundError } from '@intterra/errors';
import type { IIntegrationProfileRepository } from '@domain/repositories/integration-profile.repo.interface';
import type { Kysely } from 'kysely';

export const key = 'integration-profile.get-synced-entities' as const;

export interface SyncedEntity {
  id: string;
  externalId: string;
  incidentNumber: string;
  description: string | null;
  status: string;
  occurredAt: string;
  syncedToIncidentSvc: boolean;
  syncedAt: string | null;
  createdAt: string;
}

export type Request = {
  id: string;
  limit?: number;
};

export type Response = {
  entities: SyncedEntity[];
};

export type Deps = {
  integrationProfileRepository: IIntegrationProfileRepository;
  db: Kysely<any>;
};

export class GetSyncedEntities implements KeyedUseCase<Ctx, typeof key, Request, Response> {
  readonly key = key;

  constructor(private readonly deps: Deps) {}

  handle: Handler<Ctx, Request, Response> = async (ctx, request) => {
    const { resolvedTenantId } = ctx;
    const { integrationProfileRepository, db } = this.deps;
    const { id, limit = 10 } = request;

    // Get the integration profile
    const profile = await integrationProfileRepository.findById(new UUID(id), resolvedTenantId);

    if (!profile) {
      throw new NotFoundError('Integration profile not found');
    }

    // For now, use profile ID as external_source
    // In the future, this should be configurable or derived from workflow config
    const externalSource = `profile-${profile.id.attributes.value}`;

    const entities = await db
      .selectFrom('warehouse.incidents')
      .select([
        'id',
        'external_id as externalId',
        'incident_number as incidentNumber',
        'description',
        'status',
        'occurred_at as occurredAt',
        'synced_to_incident_svc as syncedToIncidentSvc',
        'synced_at as syncedAt',
        'created_at as createdAt',
      ])
      .where('tenant_id', '=', profile.attributes.tenantId.attributes.value)
      .where('external_source', '=', externalSource)
      .where('is_deleted', '=', false)
      .orderBy('created_at', 'desc')
      .limit(limit)
      .execute();

    return {
      entities: entities.map(e => ({
        id: e.id,
        externalId: e.externalId,
        incidentNumber: e.incidentNumber,
        description: e.description,
        status: e.status,
        occurredAt: e.occurredAt.toISOString(),
        syncedToIncidentSvc: e.syncedToIncidentSvc,
        syncedAt: e.syncedAt ? e.syncedAt.toISOString() : null,
        createdAt: e.createdAt.toISOString(),
      })),
    };
  };
}
