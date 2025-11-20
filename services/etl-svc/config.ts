import { Config } from 'effect';

export interface ServiceConfig {
  readonly server: {
    readonly port: number;
    readonly nodeEnv: string;
    readonly host: string;
  };
  readonly db: {
    readonly pgConnectionString: string;
  };
  readonly temporal: {
    readonly address: string;
    readonly namespace: string;
    readonly taskQueue: string;
  };
  readonly auth: {
    readonly enabled: boolean;
    readonly skipCasbinForPaths: readonly string[];
    readonly redis: {
      readonly host: string;
      readonly port: number;
      readonly db: number;
    };
  };
  readonly encryption: {
    readonly key: string;
  };
}

/**
 * Effect-based configuration using Config API for type-safe environment variable loading
 */
const serverConfig = Config.all({
  port: Config.integer('PORT').pipe(Config.withDefault(3000)),
  nodeEnv: Config.string('NODE_ENV').pipe(Config.withDefault('development')),
  host: Config.string('HOST').pipe(Config.withDefault('0.0.0.0')),
});

const dbConfig = Config.all({
  pgConnectionString: Config.string('DATABASE_URL').pipe(Config.withDefault('')),
});

const temporalConfig = Config.all({
  address: Config.string('TEMPORAL_ADDRESS').pipe(Config.withDefault('localhost:7233')),
  namespace: Config.string('TEMPORAL_NAMESPACE').pipe(Config.withDefault('default')),
  taskQueue: Config.string('TEMPORAL_TASK_QUEUE').pipe(Config.withDefault('etl-task-queue')),
});

const authRedisConfig = Config.all({
  host: Config.string('REDIS_HOST').pipe(Config.withDefault('localhost')),
  port: Config.integer('REDIS_PORT').pipe(Config.withDefault(6379)),
  db: Config.integer('REDIS_DB').pipe(Config.withDefault(0)),
});

const authConfig = Config.all({
  enabled: Config.string('AUTH_ENABLED')
    .pipe(Config.withDefault('false'))
    .pipe(Config.map((v) => v === 'true')),
  skipCasbinForPaths: Config.string('SKIP_CASBIN_FOR_PATHS')
    .pipe(Config.withDefault('/health'))
    .pipe(Config.map((paths) => paths.split(',') as readonly string[])),
  redis: authRedisConfig,
});

const encryptionConfig = Config.all({
  key: Config.string('ENCRYPTION_KEY').pipe(
    Config.withDefault('default-key-change-in-production'),
  ),
});

/**
 * Complete service configuration using Effect Config
 */
export const serviceConfig = Config.all({
  server: serverConfig,
  db: dbConfig,
  temporal: temporalConfig,
  auth: authConfig,
  encryption: encryptionConfig,
});

/**
 * Load configuration from environment using Effect
 * Returns an Effect that will load and validate configuration
 */
export const loadConfig = () => serviceConfig;

/**
 * Legacy function for compatibility - loads config synchronously
 * @deprecated Use loadConfig() with Effect runtime instead
 */
export function getConfigFromEnvironment(): ServiceConfig {
  return {
    server: {
      port: parseInt(process.env.PORT ?? '3000', 10),
      nodeEnv: process.env.NODE_ENV ?? 'development',
      host: process.env.HOST ?? '0.0.0.0',
    },
    db: {
      pgConnectionString: process.env.DATABASE_URL ?? '',
    },
    temporal: {
      address: process.env.TEMPORAL_ADDRESS ?? 'localhost:7233',
      namespace: process.env.TEMPORAL_NAMESPACE ?? 'default',
      taskQueue: process.env.TEMPORAL_TASK_QUEUE ?? 'etl-task-queue',
    },
    auth: {
      enabled: process.env.AUTH_ENABLED === 'true',
      skipCasbinForPaths: (process.env.SKIP_CASBIN_FOR_PATHS ?? '/health').split(','),
      redis: {
        host: process.env.REDIS_HOST ?? 'localhost',
        port: parseInt(process.env.REDIS_PORT ?? '6379', 10),
        db: parseInt(process.env.REDIS_DB ?? '0', 10),
      },
    },
    encryption: {
      key: process.env.ENCRYPTION_KEY ?? 'default-key-change-in-production',
    },
  };
}
