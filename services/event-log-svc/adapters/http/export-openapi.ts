/* v8 ignore start */

import { exportOpenAPISpec } from '@intterra/http/openapi';
import { getOpenApiInfo, type ServiceConfig } from '@src/config/environment';
import type { EventLogServiceDIContainer } from '@src/bootstrap';
import * as dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';
import { createOpenApiServer } from './server';
import { eventLogServiceRoutes } from '@features/routes';

// Load environment variables
const currentFilename = fileURLToPath(import.meta.url);
const currentDirname = path.dirname(currentFilename);
const serviceRoot = path.resolve(currentDirname, '..', '..');
const repoRoot = path.resolve(serviceRoot, '..', '..');
dotenv.config({ path: path.join(serviceRoot, '.env') });

async function main(): Promise<void> {
  let app: Awaited<ReturnType<typeof createOpenApiServer>> | undefined;

  try {
    console.log('Building Event Log Service application...');

    // Load configuration
    const config = createServiceConfigStub();

    // Build the Fastify server (without starting it)
    app = await createOpenApiServer({ config });

    // Register routes with mocked dependencies
    const container = createContainerStub();

    // register routes
    await app.register(eventLogServiceRoutes, { mediator: container.mediator });

    await app.ready();

    console.log('Exporting OpenAPI specification...');

    // Export the spec to dist/openapi/event-log-svc.json
    exportOpenAPISpec({
      app,
      fileName: 'event-log-svc',
      outputDir: path.join(repoRoot, 'dist', 'openapi'),
    });

    console.log('✓ Export complete!');
    process.exit(0);
  } catch (error) {
    console.error('Failed to export OpenAPI spec:', error);
    process.exit(1);
  } finally {
    // Clean up resources
    try {
      if (app != null) {
        await app.close();
      }
    } catch (cleanupError) {
      console.error('Error during cleanup:', cleanupError);
    }
  }
}

void main();

function createContainerStub(): EventLogServiceDIContainer {
  const createServiceStub = <T extends object>(name: string): T =>
    new Proxy(
      {},
      {
        get() {
          return () => {
            throw new Error(`${name} is not available when exporting OpenAPI specs.`);
          };
        },
      },
    ) as T;

  return {
    dbService: createServiceStub('dbService'),
    authorizationService: createServiceStub('authorizationService'),
    eventLogRepository: createServiceStub('eventLogRepository'),
    eventTypeRepository: createServiceStub('eventTypeRepository'),
    retentionPolicyRepository: createServiceStub('retentionPolicyRepository'),
    piiAccessLogRepository: createServiceStub('piiAccessLogRepository'),
    piiClassificationRuleRepository: createServiceStub('piiClassificationRuleRepository'),
    serviceBusConsumer: undefined,
    mediator: createServiceStub('mediator'),
    eventLogPublisher: createServiceStub('eventLogPublisher'),
    piiClassifier: createServiceStub('piiClassifier'),
    piiHandler: createServiceStub('piiHandler'),
  };
}

function createServiceConfigStub(): ServiceConfig {
  return {
    server: {
      port: 3000,
      nodeEnv: 'development',
    },
    db: {
      pgConnectionString: 'postgresql://stub:stub@localhost:5432/stub',
    },
    serviceBus: {
      connectionString: 'stub-connection-string',
      topicName: 'stub-topic',
      subscriptionName: 'stub-subscription',
      maxConcurrentCalls: 0,
      maxAutoLockRenewalDurationMs: 0,
      autoCreateEntities: false,
    },
    jwt: {
      jwtSecret: '',
    },
    auth: {
      casbinIgnoreAuthorization: false,
      casbinRedis: undefined,
    },
    cors: {
      allowedOrigins: [],
    },
    logging: {
      logLevel: '',
    },
    openApi: getOpenApiInfo(),
    systemUser: {
      userId: 'system',
      tenantId: 'system',
    },
  };
}
