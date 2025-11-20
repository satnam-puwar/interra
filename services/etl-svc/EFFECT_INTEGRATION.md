# Effect Library Integration in ETL Service

This document describes how the Effect library has been integrated into the ETL service for functional programming patterns, dependency injection, and error handling.

## Overview

The Effect library provides a powerful toolkit for:
- **Type-safe configuration** using Config API
- **Dependency injection** using Context and Layer APIs
- **Error handling** with typed errors and composable error handling
- **Pipeline composition** using `pipe` for readable, maintainable code
- **Conditional logic** using `Match` for exhaustive pattern matching

## Architecture

### 1. Service Layer (`infrastructure/services.ts`)

All services are defined as Effect Context Tags, enabling dependency injection:

```typescript
import { Context, Layer } from 'effect';

export class DatabaseService extends Context.Tag('DatabaseService')<
  DatabaseService,
  { readonly db: Kysely<ETLDatabase> }
>() {}

export class LoggerService extends Context.Tag('LoggerService')<
  LoggerService,
  { readonly logger: BaseLogger }
>() {}
```

**Key Services:**
- `DatabaseService` - Database connection and query execution
- `LoggerService` - Application logging
- `ODSRepositoryService` - ODS data repository
- `IntegrationProfileRepositoryService` - Integration profile repository
- `AuthorizationServiceTag` - Authorization/permissions
- `EventLogPublisherService` - Event publishing
- `TemporalClientServiceTag` - Temporal workflow client
- `ServiceBusPublisherService` - Azure Service Bus publisher
- `ConfigService` - Application configuration

### 2. Configuration (`config.ts`)

Effect's `Config` API provides type-safe environment variable loading:

```typescript
import { Config } from 'effect';

const serverConfig = Config.all({
  port: Config.integer('PORT').pipe(Config.withDefault(3000)),
  nodeEnv: Config.string('NODE_ENV').pipe(Config.withDefault('development')),
  host: Config.string('HOST').pipe(Config.withDefault('0.0.0.0')),
});

export const serviceConfig = Config.all({
  server: serverConfig,
  db: dbConfig,
  temporal: temporalConfig,
  serviceBus: serviceBusConfig,
  auth: authConfig,
});

export const loadConfig = () => serviceConfig;
```

**Benefits:**
- Type-safe configuration with validation
- Default values using `withDefault`
- Composable config sections
- Failed config loading results in typed errors

### 3. Bootstrap with Layers (`bootstrap-effect.ts`)

Services are composed using Effect's Layer API:

```typescript
import { Effect, Layer, pipe } from 'effect';

export const createServiceLayersEffect = (config: ServiceConfig, logger: BaseLogger) =>
  Effect.gen(function* () {
    // Create all services with proper error handling
    const db = yield* createDatabaseLayerEffect(config, logger);
    const authorizationService = yield* createAuthorizationLayerEffect(config, logger);
    const eventLogPublisher = yield* createEventPublisherLayerEffect();
    const { entitiesSyncedPublisher } = yield* createServiceBusPublishersEffect(config, logger);
    const temporalClient = yield* createTemporalClientEffect(config, logger);

    // Create repositories
    const odsRepository = new PgODSRepository(db);
    const integrationProfileRepository = new PgIntegrationProfileRepository(db);

    return {
      db,
      odsRepository,
      integrationProfileRepository,
      authorizationService,
      eventLogPublisher,
      temporalClient,
      entitiesSyncedPublisher,
    };
  });
```

**Benefits:**
- Declarative service composition
- Automatic resource management
- Proper dependency ordering
- Error handling at each layer

### 4. Workflow Logic with Pipe (`infrastructure/temporal/workflows/cloud-pull.workflow.ts`)

Temporal workflows use Effect's `pipe` for composable logic:

```typescript
import { Effect, Match, pipe } from 'effect';

// Pattern matching for data source selection
const fetchDataBySourceType = (dataSourceType, dataSourceConfig) =>
  Match.value(dataSourceType).pipe(
    Match.when('database', () => fetchFromDatabase(dataSourceConfig)),
    Match.when('web_service', () => fetchFromWebService(dataSourceConfig)),
    Match.when('esri_service', () => fetchFromESRIService(dataSourceConfig)),
    Match.when('file_location', () => fetchFromFileLocation(dataSourceConfig)),
    Match.exhaustive, // Ensures all cases are handled
  );

// Composable workflow using pipe
export async function cloudPullWorkflow(input: CloudPullWorkflowInput) {
  const workflowProgram = pipe(
    // Step 1: Fetch data
    Effect.tryPromise({
      try: () => fetchDataBySourceType(input.dataSourceType, input.dataSourceConfig),
      catch: (error) => new Error(`Failed to fetch: ${error}`),
    }),
    // Step 2: Validate result
    Effect.flatMap((fetchResult) => validateFetchResult(fetchResult, input.dataSourceType)),
    // Step 3: Check for empty data
    Effect.flatMap((validatedResult) => {
      if ('isEmpty' in validatedResult && validatedResult.isEmpty) {
        return Effect.succeed(createWorkflowResult(true, 0, 0, ['No data fetched']));
      }
      return Effect.succeed(validatedResult);
    }),
    // Step 4: Store data
    Effect.flatMap((result) => {
      const data = result.data || [];
      return pipe(
        storeData(input.profileId, input.profileName, input.tenantId, input.dataSourceType, input.entityType, data),
        Effect.map((storeResult) => createWorkflowResult(true, result.recordCount || 0, storeResult.storedCount)),
      );
    }),
    // Step 5: Error handling
    Effect.catchAll((error) =>
      Effect.succeed(createWorkflowResult(false, 0, 0, [error.message])),
    ),
  );

  return Effect.runPromise(workflowProgram);
}
```

**Benefits:**
- Sequential steps are clear and readable
- Error handling is centralized
- Each step has proper types
- Easy to add/remove/reorder steps

### 5. Use Cases with Effect (`features/integration-profiles/create-integration-profile-effect.use-case.ts`)

Use cases use Effect for composable business logic:

```typescript
export class CreateIntegrationProfileEffect implements KeyedUseCase<Ctx, typeof key, Request, Response> {
  handle: Handler<Ctx, Request, Response> = async (ctx, request) => {
    const program = pipe(
      // Step 1: Prepare configs
      Effect.sync(() => addVersionToConfigs(request)),
      
      // Step 2: Create entity
      Effect.map((configs) => IntegrationProfile.create(...)),
      
      // Step 3: Save profile
      Effect.flatMap((profile) =>
        Effect.tryPromise({
          try: () => integrationProfileRepository.save(profile),
          catch: (error) => new Error(`Failed to save: ${error}`),
        }),
      ),
      
      // Step 4: Create Temporal schedule if active
      Effect.flatMap((savedProfile) =>
        savedProfile.attributes.isActive
          ? pipe(
              createTemporalSchedule(savedProfile, temporalClient, logger),
              Effect.flatMap(({ workflowId, scheduleId }) => {
                savedProfile.setTemporalWorkflowId(workflowId, principal.userId);
                if (scheduleId) savedProfile.setTemporalScheduleId(scheduleId, principal.userId);
                return Effect.tryPromise({
                  try: () => integrationProfileRepository.save(savedProfile),
                  catch: (error) => new Error(`Failed to update: ${error}`),
                });
              }),
            )
          : Effect.succeed(savedProfile),
      ),
      
      // Step 5: Publish event
      Effect.tap((savedProfile) =>
        Effect.sync(() => events.add(key, eventDetails)),
      ),
      
      // Step 6: Map to response
      Effect.map((savedProfile) => ({ profile: { ... } })),
    );

    return Effect.runPromise(program);
  };
}
```

**Benefits:**
- Business logic is composed functionally
- Each step has clear purpose
- Error handling at each async operation
- Easy to test individual steps
- Conditional logic (if active) integrated cleanly

### 6. Main Entry Point (`main-effect.ts`)

Application bootstrapping uses Effect for the entire startup sequence:

```typescript
const mainProgram = pipe(
  // Step 1: Load configuration
  Effect.sync(() => loadConfig()),
  Effect.flatMap((configEffect) => Effect.tryPromise({
    try: () => Effect.runPromise(configEffect),
    catch: (error) => new Error(`Failed to load config: ${error}`),
  })),
  
  // Step 2: Create DI container
  Effect.flatMap((config) =>
    pipe(
      createServiceLayersEffect(config, logger),
      Effect.map((diContainer) => ({ config, diContainer })),
    ),
  ),
  
  // Step 3: Build mediator
  Effect.map(({ config, diContainer }) => ({
    config,
    diContainer,
    mediator: buildMediator(diContainer),
  })),
  
  // Step 4: Start HTTP server
  Effect.flatMap(({ config, diContainer, mediator }) =>
    pipe(
      startHttpServer(config, mediator, diContainer.authorizationService),
      Effect.map((server) => ({ config, diContainer, server })),
    ),
  ),
  
  // Step 5: Start Temporal worker
  Effect.flatMap(({ config, diContainer }) => startTemporalWorker(config, diContainer)),
  
  // Error handling
  Effect.catchAll((error) =>
    Effect.sync(() => {
      logger.error({ err: error }, 'Failed to start service');
      process.exit(1);
    }),
  ),
);

await Effect.runPromise(mainProgram);
```

## Key Patterns

### 1. Effect.sync vs Effect.tryPromise

- **Effect.sync**: For synchronous operations
  ```typescript
  Effect.sync(() => someValue)
  ```

- **Effect.tryPromise**: For async operations with error handling
  ```typescript
  Effect.tryPromise({
    try: () => asyncOperation(),
    catch: (error) => new Error(`Failed: ${error}`),
  })
  ```

### 2. pipe for Composition

The `pipe` function creates readable data transformation pipelines:

```typescript
pipe(
  initialValue,
  Effect.map(transform),
  Effect.flatMap(asyncTransform),
  Effect.tap(sideEffect),
  Effect.catchAll(handleError),
)
```

### 3. Effect.gen for Imperative Style

When you need an imperative style, use `Effect.gen`:

```typescript
Effect.gen(function* () {
  const result1 = yield* step1();
  const result2 = yield* step2(result1);
  return result2;
})
```

### 4. Match for Exhaustive Pattern Matching

`Match` ensures all cases are handled:

```typescript
Match.value(dataSourceType).pipe(
  Match.when('database', () => handleDatabase()),
  Match.when('web_service', () => handleWebService()),
  Match.when('esri_service', () => handleESRI()),
  Match.when('file_location', () => handleFile()),
  Match.exhaustive, // Compile error if cases missing
)
```

### 5. Effect.catchAll for Error Handling

Centralized error handling:

```typescript
pipe(
  riskyOperation(),
  Effect.catchAll((error) =>
    Effect.succeed(fallbackValue) // Convert to success
    // OR
    Effect.fail(new CustomError(error)) // Transform error
  ),
)
```

## Migration Strategy

The codebase includes both legacy and Effect-based implementations:

1. **Legacy files** (current implementation):
   - `main.ts` - Original imperative bootstrap
   - `bootstrap.ts` - Traditional DI container
   - `create-integration-profile.use-case.ts` - Traditional use case

2. **Effect files** (new implementation):
   - `main-effect.ts` - Effect-based bootstrap
   - `bootstrap-effect.ts` - Effect Layers for DI
   - `create-integration-profile-effect.use-case.ts` - Effect-based use case

3. **Shared files** (updated for Effect):
   - `config.ts` - Supports both approaches
   - `infrastructure/services.ts` - Effect service definitions
   - `cloud-pull.workflow.ts` - Uses Effect pipe and Match

### Recommended Migration Path

1. Keep legacy code running in production
2. Use Effect for new features
3. Gradually migrate use cases one at a time
4. Test thoroughly before switching main entry point
5. Use `main-effect.ts` when all critical paths are migrated

## Benefits of Effect Integration

1. **Type Safety**: Compile-time guarantees for error handling
2. **Composability**: Build complex logic from simple pieces
3. **Readability**: `pipe` makes data flow explicit
4. **Testability**: Each Effect can be tested in isolation
5. **Error Handling**: Structured, typed errors throughout
6. **Resource Management**: Automatic cleanup with Layers
7. **Dependency Injection**: Context and Layers provide clean DI
8. **Pattern Matching**: Exhaustive checks with Match

## Running the Effect-based Version

To use the Effect-based main file:

```bash
# Update package.json or run directly
npx tsx main-effect.ts

# Or build and run
npm run build
node dist/main-effect.js
```

## Further Reading

- [Effect Documentation](https://effect.website/)
- [Effect Tutorial](https://effect.website/docs/tutorial)
- [Effect Examples](https://github.com/Effect-TS/effect/tree/main/packages/effect/examples)
