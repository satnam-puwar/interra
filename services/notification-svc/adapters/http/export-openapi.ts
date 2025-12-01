/* v8 ignore start */

import { createOpenApiServer } from '@adapters/http/server';
import type { Ctx } from '@intterra/event-log';
import { exportOpenAPISpec } from '@intterra/http/openapi';
import { Mediator } from '@intterra/mediator';
import type { NotificationServiceMediator } from '@src/bootstrap';
import { getOpenApiInfo, type ServiceConfig } from '@src/config';
import { notificationServiceRoutes } from '@src/features/routes';
import type { UseCaseKey, UseCaseMap } from '@src/features/use-cases';
import * as dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';

// Load environment variables
const currentFilename = fileURLToPath(import.meta.url);
const currentDirname = path.dirname(currentFilename);
const serviceRoot = path.resolve(currentDirname, '..', '..');
const repoRoot = path.resolve(serviceRoot, '..', '..');
dotenv.config({ path: path.join(serviceRoot, '.env') });

async function main(): Promise<void> {
  let app: Awaited<ReturnType<typeof createOpenApiServer>> | undefined;

  try {
    console.log('Building Notification Service application...');

    // Load configuration
    const config = createServiceConfigStub();

    // Build the Fastify server (without starting it)
    app = await createOpenApiServer({ config });

    // Register routes with mocked dependencies
    const mediator = createMediatorStub();
    app.register(notificationServiceRoutes, {
      mediator,
    });

    await app.ready();

    console.log('Exporting OpenAPI specification...');

    // Export the spec to dist/openapi/notification-svc.json
    exportOpenAPISpec({
      app,
      fileName: 'notification-svc',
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

function createMediatorStub(): NotificationServiceMediator {
  return new Mediator<Ctx, UseCaseKey, UseCaseMap>({
    useCases: [],
  });
}

function createServiceConfigStub(): ServiceConfig {
  return {
    server: {
      port: 3005,
      nodeEnv: 'development',
    },
    db: {
      pgConnectionString: 'postgresql://stub:stub@localhost:5432/stub',
    },
    jwt: {
      jwtSecret: '',
    },
    auth: {
      casbinIgnoreAuthorization: false,
      casbinRedis: undefined,
    },
    serviceBus: {
      connectionString: undefined,
      notificationEventsTopic: 'notification',
      dispatcherQueue: 'notification-dispatcher',
    },
    cors: {
      allowedOrigins: [],
    },
    logging: {
      logLevel: '',
    },
    openApi: getOpenApiInfo(),
  };
}
