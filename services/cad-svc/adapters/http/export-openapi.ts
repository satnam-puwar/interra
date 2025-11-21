/* v8 ignore start */

import { createOpenApiServer, registerCadRoutes } from '@adapters/http/server';
import { exportOpenAPISpec } from '@intterra/http/openapi';
import { Mediator } from '@intterra/mediator';
import type { CadServiceMediator } from '@src/bootstrap';
import type { ServiceConfig } from '@src/config';
import type { Ctx, UseCaseKey, UseCaseMap } from '@src/features/use-cases';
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
    console.log('Building Cad Service application...');

    // Load configuration
    const config = createServiceConfigStub();

    // Build the Fastify server (without starting it)
    app = await createOpenApiServer({ config });

    // Register routes with mocked dependencies
    const mediator = createMediatorStub();
    await registerCadRoutes(app, { mediator });

    await app.ready();

    console.log('Exporting OpenAPI specification...');

    // Export the spec to dist/openapi/cad-svc.json
    exportOpenAPISpec({
      app,
      fileName: 'cad-svc',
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

function createMediatorStub(): CadServiceMediator {
  return new Mediator<Ctx, UseCaseKey, UseCaseMap>({
    useCases: [],
  });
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
    openApi: {
      info: {
        title: 'Event Log Service API',
        version: '1.0.0',
        description: 'API documentation for the Event Log Service',
      },
    },
  };
}
