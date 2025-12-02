/* v8 ignore start */

import { createOpenApiServer } from '@adapters/http/server';
import { exportOpenAPISpec } from '@intterra/http/openapi';
import { Mediator } from '@intterra/mediator';
import type { ETLServiceMediator } from '@src/bootstrap';
import { getOpenApiInfo, type ServiceConfig } from '@src/config';
import { healthRoutes } from '@src/features/health/routes';
import type { UseCaseKey, UseCaseMap } from '@src/features/use-cases';
import type { Ctx } from '@intterra/event-log';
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
    console.log('Building ETL Service application...');

    // Load configuration
    const config = createServiceConfigStub();

    // Build the Fastify server (without starting it)
    app = await createOpenApiServer({ config });

    // Register routes with mocked dependencies
    const mediator = createMediatorStub();
    app.register(healthRoutes, {
      mediator,
      prefix: '/health',
    });

    await app.ready();

    console.log('Exporting OpenAPI specification...');

    // Export the spec to dist/openapi/etl-svc.json
    exportOpenAPISpec({
      app,
      fileName: 'etl-svc',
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

function createMediatorStub(): ETLServiceMediator {
  return new Mediator<Ctx, UseCaseKey, UseCaseMap>({
    useCases: [],
  });
}

function createServiceConfigStub(): ServiceConfig {
  return {
    server: {
      port: 3000,
      nodeEnv: 'development',
      host: '0.0.0.0',
      corsOrigins: [],
    },
    db: {
      pgConnectionString: 'postgresql://stub:stub@localhost:5432/stub',
    },
    temporal: {
      address: 'localhost:7233',
      namespace: 'default',
    },
    auth: {
      enabled: false,
      skipCasbinForPaths: ['/health'],
      redis: {
        host: 'localhost',
        port: 6379,
        db: 0,
      },
    },
    encryption: {
      key: 'stub-key',
    },
    openApi: getOpenApiInfo(),
  };
}
