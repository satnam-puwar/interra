# Effect Integration in ETL Service

This document describes how the Effect library has been integrated throughout the ETL service, replacing traditional Promise-based async code with Effect's functional programming patterns.

## Overview

The ETL service now uses Effect for:
- **Dependency Injection** via Context and Layers
- **Configuration Management** with type-safe Config API
- **Error Handling** with explicit error types
- **Pipeline Composition** using `pipe` and `Effect.gen`
- **Workflow Orchestration** with functional control flow

## Architecture

### Service Layer (`infrastructure/services.ts`)

Defines all services using Effect's Context Tags:

```typescript
export class DatabaseService extends Context.Tag('DatabaseService')<
  DatabaseService,
  { readonly db: Kysely<ETLDatabase> }
>() {}

export class LoggerService extends Context.Tag('LoggerService')<
  LoggerService,
  { readonly logger: BaseLogger }
>() {}
```

Each service has a corresponding Layer factory:

```typescript
export const makeDatabaseLayer = (db: Kysely<ETLDatabase>): Layer.Layer<DatabaseService> =>
  Layer.succeed(DatabaseService, { db });
```

### Configuration (`config.ts`)

Uses Effect's Config API for type-safe environment variable loading:

```typescript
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

### Bootstrap (`bootstrap.ts`)

Service initialization using Effect.gen for imperative-style async operations:

```typescript
const createDatabaseEffect = (config: ServiceConfig, logger: BaseLogger) =>
  Effect.gen(function* () {
    const db = new Kysely<ETLDatabase>({
      dialect: new PostgresDialect({
        pool: new pg.Pool({
          connectionString: config.db.pgConnectionString,
        }),
      }),
      plugins: [new CamelCasePlugin()],
    });

    // Test database connection
    yield* Effect.tryPromise({
      try: () => db.selectFrom('etl.integration_profiles').selectAll().limit(1).execute(),
      catch: (error) => {
        logger.error({ err: error }, '❌ Database connection failed');
        return new Error('Database connection failed');
      },
    });

    logger.info('✅ Database connection successful');
    return db;
  });
```

All services are composed in parallel:

```typescript
export const createServiceLayersEffect = (config: ServiceConfig, logger: BaseLogger) =>
  Effect.gen(function* () {
    const db = yield* createDatabaseEffect(config, logger);
    const authorizationService = yield* createAuthorizationEffect(config, logger);
    const eventLogPublisher = yield* createEventPublisherEffect();
    const { entitiesSyncedPublisher } = yield* createServiceBusPublishersEffect(config, logger);
    const temporalClient = yield* createTemporalClientEffect(config, logger);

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
    } satisfies ETLServiceDIContainer;
  });
```

### Main Entry Point (`main.ts`)

Application startup using Effect pipeline:

```typescript
const mainProgram = pipe(
  // Step 1: Load configuration
  Effect.sync(() => {
    logger.info(`Starting ${SERVICE_NAME}...`);
    return loadConfig();
  }),
  Effect.flatMap((configEffect) =>
    Effect.tryPromise({
      try: () => Effect.runPromise(configEffect),
      catch: (error) => new Error(`Failed to load config: ${error}`),
    }),
  ),
  Effect.tap((config) =>
    Effect.sync(() => logger.info('Configuration loaded', { ... })),
  ),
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

Effect.runPromise(mainProgram);
```

### Temporal Workflows (`infrastructure/temporal/workflows/cloud-pull.workflow.ts`)

Workflow logic using Effect pipe and Match for exhaustive pattern matching:

```typescript
const fetchDataBySourceType = (dataSourceType, dataSourceConfig) =>
  Match.value(dataSourceType).pipe(
    Match.when('database', () => fetchFromDatabase(dataSourceConfig)),
    Match.when('web_service', () => fetchFromWebService(dataSourceConfig)),
    Match.when('esri_service', () => fetchFromESRIService(dataSourceConfig)),
    Match.when('file_location', () => fetchFromFileLocation(dataSourceConfig)),
    Match.exhaustive,
  );

export async function cloudPullWorkflow(input: CloudPullWorkflowInput): Promise<CloudPullWorkflowResult> {
  const workflowProgram = pipe(
    // Step 1: Fetch data
    Effect.tryPromise({
      try: () => fetchDataBySourceType(input.dataSourceType, input.dataSourceConfig),
      catch: (error) => new Error(`Failed to fetch data: ${error}`),
    }),
    // Step 2: Validate
    Effect.flatMap((fetchResult) => validateFetchResult(fetchResult, input.dataSourceType)),
    // Step 3: Check if empty
    Effect.flatMap((validatedResult) => {
      const result = validatedResult as FetchResult & { isEmpty?: boolean };
      if (result.isEmpty) {
        return Effect.succeed(createWorkflowResult(true, 0, 0, ['No data fetched']));
      }
      // Step 4: Store data
      const recordsFetched = result.recordCount || 0;
      const data = (result.data || []) as Record<string, unknown>[];
      return pipe(
        storeData(input.profileId, input.profileName, input.tenantId, input.dataSourceType, data),
        Effect.map((storeResult) => createWorkflowResult(true, recordsFetched, storeResult.storedCount)),
      );
    }),
    // Error handling
    Effect.catchAll((error) =>
      Effect.succeed(createWorkflowResult(false, 0, 0, [error instanceof Error ? error.message : String(error)])),
    ),
  );

  return Effect.runPromise(workflowProgram);
}
```

### Use Cases (`features/integration-profiles/create-integration-profile.use-case.ts`)

Use cases refactored with Effect pipelines:

```typescript
// Helper functions using Effect
const addVersionToConfigs = (request: Request) =>
  Effect.sync(() => ({
    dbConfig: request.dbConfig ? { version: 1 as const, ...request.dbConfig } : null,
    // ... other configs
  }));

const convertScheduleToTemporal = (scheduleType, scheduleConfig, logger) =>
  pipe(
    Effect.sync(() => ({ intervalSeconds: undefined, cronSchedule: undefined })),
    Effect.map((result) => {
      if (!scheduleType || !scheduleConfig) return result;
      // Conversion logic
      return result;
    }),
  );

const createTemporalSchedule = (profile, temporalClient, principal, logger) =>
  pipe(
    Effect.sync(() => ({
      hasSchedule: !!(profile.attributes.scheduleType && profile.attributes.scheduleConfig),
      workflowId: `workflow-${profile.id.attributes.value}`,
      scheduleId: `schedule-${profile.id.attributes.value}`,
    })),
    Effect.tap(({ hasSchedule }) =>
      Effect.sync(() => logger.info('Checking schedule...', { hasSchedule })),
    ),
    Effect.flatMap(({ hasSchedule, workflowId, scheduleId }) => {
      profile.setTemporalWorkflowId(workflowId, principal.userId);
      if (!hasSchedule) {
        return Effect.succeed({ profile, scheduleCreated: false });
      }
      // Create schedule with error handling
      return pipe(
        convertScheduleToTemporal(...),
        Effect.flatMap(({ intervalSeconds, cronSchedule }) =>
          Effect.tryPromise({
            try: () => temporalClient.createSchedule({ ... }),
            catch: (error) => new Error(`Failed to create schedule: ${error}`),
          }).pipe(
            Effect.map(() => {
              profile.setTemporalScheduleId(scheduleId, principal.userId);
              return { profile, scheduleCreated: true };
            }),
            Effect.catchAll((error) =>
              Effect.sync(() => {
                logger.error('Schedule creation failed', { error });
                return { profile, scheduleCreated: false };
              }),
            ),
          ),
        ),
      );
    }),
  );

// Main handler using Effect pipeline
handle: Handler<Ctx, Request, Response> = async (ctx, request) => {
  const program = pipe(
    addVersionToConfigs(request),
    Effect.map((configs) => IntegrationProfile.create({ ... })),
    Effect.flatMap((profile) =>
      Effect.tryPromise({
        try: () => integrationProfileRepository.save(profile),
        catch: (error) => new Error(`Failed to save: ${error}`),
      }),
    ),
    Effect.flatMap((savedProfile) =>
      savedProfile.attributes.isActive
        ? pipe(
            createTemporalSchedule(savedProfile, temporalClient, principal, logger),
            Effect.flatMap(({ profile, scheduleCreated }) =>
              Effect.tryPromise({
                try: () => integrationProfileRepository.save(profile),
                catch: (error) => new Error(`Failed to update: ${error}`),
              }).pipe(Effect.map(() => ({ profile, scheduleCreated }))),
            ),
          )
        : Effect.succeed({ profile: savedProfile, scheduleCreated: false }),
    ),
    Effect.tap(({ profile, scheduleCreated }) =>
      Effect.sync(() => events.add(key, { ... })),
    ),
    Effect.map(({ profile }) => ({ profile: { ... } })),
  );

  return Effect.runPromise(program);
};
```

## Key Effect Patterns Used

### 1. Effect.sync
For synchronous operations:
```typescript
Effect.sync(() => {
  logger.info('Starting...');
  return someValue;
})
```

### 2. Effect.tryPromise
For async operations with error handling:
```typescript
Effect.tryPromise({
  try: () => asyncOperation(),
  catch: (error) => new Error(`Operation failed: ${error}`),
})
```

### 3. Effect.gen
For imperative-style async code:
```typescript
Effect.gen(function* () {
  const db = yield* createDatabase();
  const auth = yield* createAuth();
  return { db, auth };
})
```

### 4. pipe with Effect combinators
For functional pipelines:
```typescript
pipe(
  Effect.sync(() => initial),
  Effect.map(transform),
  Effect.flatMap(asyncTransform),
  Effect.tap(sideEffect),
  Effect.catchAll(handleError),
)
```

### 5. Match for pattern matching
For exhaustive conditionals:
```typescript
Match.value(dataSourceType).pipe(
  Match.when('database', () => handleDatabase()),
  Match.when('web_service', () => handleWebService()),
  Match.exhaustive,
)
```

### 6. Effect.flatMap
For chaining dependent operations:
```typescript
pipe(
  Effect.succeed(value),
  Effect.flatMap((v) => anotherEffect(v)),
)
```

### 7. Effect.catchAll
For comprehensive error handling:
```typescript
pipe(
  riskyOperation,
  Effect.catchAll((error) =>
    Effect.sync(() => {
      logger.error(error);
      return defaultValue;
    }),
  ),
)
```

## Benefits

1. **Type Safety**: All effects carry their error types
2. **Composability**: Operations combine naturally with pipe
3. **Error Handling**: Explicit, typed error handling at each step
4. **Testability**: Effect programs are pure and testable
5. **Readability**: Clear data flow from top to bottom
6. **Resource Management**: Automatic cleanup with Layer API

## Migration Strategy

The service now fully uses Effect patterns. Key files:
- ✅ `config.ts` - Effect Config API
- ✅ `bootstrap.ts` - Effect.gen for service initialization
- ✅ `main.ts` - Effect pipeline for app startup
- ✅ `workflows/cloud-pull.workflow.ts` - Effect pipe + Match
- ✅ `use-cases/*.use-case.ts` - Effect pipelines for business logic

All new code should follow these Effect patterns for consistency.
