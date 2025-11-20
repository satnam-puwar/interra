import * as activity from '@temporalio/activity';
import { Effect, pipe } from 'effect';
import type { IODSRepository } from '@domain/repositories/ods.repo.interface';
import { ODSEntity } from '@domain/entities/ods-entity.entity';
import { UUID } from '@intterra/shared-domain/value-objects';

export interface IngestEntitiesToODSConfig {
  entities: Array<{
    externalId: string;
    data: Record<string, unknown>;
  }>;
  integrationId: string;
  createdBy: string; // UUID string for audit
}

export interface IngestEntitiesToODSResult {
  storedCount: number;
  failed: number;
  storedEntityIds: string[];
  errors?: string[] | undefined;
}

// Activity context with injected dependencies
export interface ActivityContext {
  odsRepository?: IODSRepository | undefined;
}

type EntitySaveResult =
  | { success: true; entityId: string }
  | { success: false; error: string; externalId: string };

// Helper: Create ODS entity from config
const createODSEntity = (
  entity: IngestEntitiesToODSConfig['entities'][0],
  integrationId: UUID,
  createdBy: UUID,
): ODSEntity =>
  ODSEntity.create(
    {
      integrationId,
      externalId: entity.externalId,
      rawEntity: entity.data,
      transformedEntity: entity.data, // Initially same as raw, transformations applied later
    },
    {
      createdBy,
      updatedBy: createdBy,
    },
  );

// Helper: Save single entity with error handling
const saveEntity = (
  entity: ODSEntity,
  repository: IODSRepository,
): Effect.Effect<EntitySaveResult, never> =>
  pipe(
    Effect.tryPromise({
      try: () => repository.save(entity),
      catch: (error) => error,
    }),
    Effect.map((saved) => ({
      success: true as const,
      entityId: saved.id.attributes.value,
    })),
    Effect.catchAll((error) => {
      const errorMsg = error instanceof Error ? error.message : 'Unknown error';
      activity.log.error('Failed to store entity', {
        externalId: entity.attributes.externalId,
        error: errorMsg,
      });
      return Effect.succeed({
        success: false as const,
        error: `Failed to store entity ${entity.attributes.externalId}: ${errorMsg}`,
        externalId: entity.attributes.externalId,
      });
    }),
  );

// Helper: Process all entities
const processEntities = (
  entities: ODSEntity[],
  repository: IODSRepository,
): Effect.Effect<EntitySaveResult[], never> =>
  Effect.all(entities.map((entity) => saveEntity(entity, repository)), {
    concurrency: 'unbounded',
  });

// Helper: Aggregate results
const aggregateResults = (
  results: EntitySaveResult[],
): {
  storedEntityIds: string[];
  errors: string[];
} => {
  const storedEntityIds: string[] = [];
  const errors: string[] = [];

  for (const result of results) {
    if (result.success) {
      storedEntityIds.push(result.entityId);
    } else {
      errors.push(result.error);
    }
  }

  return { storedEntityIds, errors };
};

// Helper: Create final result
const createResult = (
  storedEntityIds: string[],
  errors: string[],
): IngestEntitiesToODSResult => ({
  storedCount: storedEntityIds.length,
  failed: errors.length,
  storedEntityIds,
  ...(errors.length > 0 && { errors }),
});

/**
 * Activity: Ingest generic entities to the data warehouse
 * Data will be available for target services to pull via warehouse API or event subscription
 */
export async function ingestEntitiesToODS(
  config: IngestEntitiesToODSConfig,
  context?: ActivityContext,
): Promise<IngestEntitiesToODSResult> {
  activity.log.info('Ingesting entities to warehouse', {
    count: config.entities.length,
    integrationId: config.integrationId,
  });

  // Early return if no repository configured
  if (!context?.odsRepository) {
    activity.log.error('Warehouse repository not configured - cannot store entities');
    return {
      storedCount: 0,
      failed: config.entities.length,
      storedEntityIds: [],
      errors: ['Warehouse repository not configured'],
    };
  }

  const ingestEffect = pipe(
    // 1. Parse UUIDs
    Effect.sync(() => ({
      integrationId: new UUID(config.integrationId),
      createdBy: new UUID(config.createdBy),
    })),
    // 2. Create ODS entities
    Effect.map(({ integrationId, createdBy }) =>
      config.entities.map((entity) =>
        createODSEntity(entity, integrationId, createdBy),
      ),
    ),
    // 3. Process all entities
    Effect.flatMap((entities) => processEntities(entities, context.odsRepository!)),
    // 4. Aggregate results
    Effect.map(aggregateResults),
    // 5. Create final result
    Effect.map(({ storedEntityIds, errors }) => {
      activity.log.info('Entities ingested to warehouse', {
        storedCount: storedEntityIds.length,
        failed: errors.length,
        integrationId: config.integrationId,
      });
      return createResult(storedEntityIds, errors);
    }),
    Effect.catchAll((error: unknown) => {
      const errorMsg = error instanceof Error ? error.message : 'Unknown error';
      activity.log.error('Failed to ingest entities to warehouse', { error: errorMsg });
      return Effect.succeed({
        storedCount: 0,
        failed: config.entities.length,
        storedEntityIds: [],
        errors: [errorMsg],
      });
    }),
  );

  return Effect.runPromise(ingestEffect);
}
