export interface ServiceConfig {
  readonly server: {
    readonly port: number;
    readonly nodeEnv: string;
    readonly host: string;
    readonly corsOrigins: readonly string[];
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
 * Load configuration from environment variables
 * Returns a ServiceConfig object with all required settings
 */
export function loadConfig(): ServiceConfig {
  const nodeEnv = process.env.NODE_ENV ?? 'development';

  // Validate encryption key in production
  const encryptionKey = process.env.ENCRYPTION_KEY ?? 'default-key-change-in-production';
  if (nodeEnv === 'production' && process.env.ENCRYPTION_KEY === undefined) {
    throw new Error('ENCRYPTION_KEY environment variable is required in production');
  }

  // Parse CORS origins: trim each entry and filter out empty strings
  const corsOrigins = (process.env.CORS_ORIGINS ?? '')
    .split(',')
    .map(url => url.trim())
    .filter(url => url !== '');

  return {
    server: {
      port: parseInt(process.env.PORT ?? '3000', 10),
      nodeEnv,
      host: process.env.HOST ?? '0.0.0.0',
      corsOrigins,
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
      key: encryptionKey,
    },
  };
}
