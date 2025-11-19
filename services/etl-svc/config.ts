export interface ServiceConfig {
  server: {
    port: number;
    nodeEnv: string;
    host: string;
  };
  db: {
    pgConnectionString: string;
  };
  temporal: {
    address: string;
    namespace: string;
    taskQueue: string;
  };
  serviceBus: {
    connectionString: string;
    entitiesSyncedTopic: string;
  };
  auth: {
    enabled: boolean;
    skipCasbinForPaths: string[];
    redis: {
      host: string;
      port: number;
      db: number;
    };
  };
}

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
    serviceBus: {
      connectionString: process.env.AZURE_SERVICE_BUS_CONNECTION_STRING ?? '',
      entitiesSyncedTopic: process.env.AZURE_SERVICE_BUS_ENTITIES_SYNCED_TOPIC ?? 'warehouse.entities.synced',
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
  };
}
