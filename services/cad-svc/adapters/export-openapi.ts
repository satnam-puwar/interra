#!/usr/bin/env tsx
/**
 * Export OpenAPI specification for the Cad Service.
 * 
 * This script builds the Fastify server (without starting it) and exports
 * the OpenAPI spec to a JSON file in the openapi/ directory.
 * 
 * Note: This script requires a valid database connection and other services
 * configured in .env file to fully initialize the service. For CI/CD, ensure
 * the environment is properly configured before running this script.
 * 
 * Usage:
 *   pnpm --filter @intterra/cad-svc openapi:export
 *   OR
 *   tsx services/cad-svc/adapters/export-openapi.ts
 */

import { buildServer } from '@adapters/http/server';
import { exportOpenAPISpec } from '@intterra/http/openapi';
import { getConfigFromEnvironment } from '@src/config';
import { buildMediator, createCadServiceContainer } from '@src/bootstrap';
import * as dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';

// Load environment variables
const currentFilename = fileURLToPath(import.meta.url);
const currentDirname = path.dirname(currentFilename);
const serviceRoot = path.resolve(currentDirname, '..');
dotenv.config({ path: path.join(serviceRoot, '.env') });

async function main(): Promise<void> {
  let container: Awaited<ReturnType<typeof createCadServiceContainer>> | undefined;
  let app: Awaited<ReturnType<typeof buildServer>> | undefined;

  try {
    console.log('Building Cad Service application...');

    // Load configuration
    const config = getConfigFromEnvironment();

    // Create DI container and mediator
    container = await createCadServiceContainer({ config });
    const mediator = buildMediator(container);

    // Build the Fastify server (without starting it)
    app = await buildServer({
      config,
      diContainer: container,
      mediator,
    });

    console.log('Exporting OpenAPI specification...');

    // Export the spec to openapi/cad-v1.json
    await exportOpenAPISpec({
      app,
      fileName: 'cad-v1',
      outputDir: path.join(process.cwd(), 'openapi'),
    });

    console.log('✓ Export complete!');
    process.exit(0);
  } catch (error) {
    console.error('Failed to export OpenAPI spec:', error);
    process.exit(1);
  } finally {
    // Clean up resources
    try {
      if (app) {
        await app.close();
      }
      if (container?.dbService) {
        await container.dbService.close();
      }
    } catch (cleanupError) {
      console.error('Error during cleanup:', cleanupError);
    }
  }
}

void main();
