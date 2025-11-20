#!/usr/bin/env tsx
/**
 * Export OpenAPI specification for the Public Users Service.
 * 
 * This script builds the Fastify server (without starting it) and exports
 * the OpenAPI spec to a JSON file in the openapi/ directory.
 * 
 * Note: This script requires a valid database connection and other services
 * configured in .env file to fully initialize the service. For CI/CD, ensure
 * the environment is properly configured before running this script.
 * 
 * Usage:
 *   pnpm --filter @intterra/public-users openapi:export
 *   OR
 *   tsx services/public-users/adapters/export-openapi.ts
 */

import { buildServer } from '../adapters/http/server';
import { exportOpenAPISpec } from '@intterra/http/openapi';
import * as dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';

// Load environment variables
const currentFilename = fileURLToPath(import.meta.url);
const currentDirname = path.dirname(currentFilename);
const serviceRoot = path.resolve(currentDirname, '..');
dotenv.config({ path: path.join(serviceRoot, '.env') });

async function main(): Promise<void> {
  let app: Awaited<ReturnType<typeof buildServer>> | undefined;

  try {
    console.log('Building Public Users Service application...');

    // Build the Fastify server (without starting it)
    app = await buildServer();

    console.log('Exporting OpenAPI specification...');

    // Export the spec to openapi/public-users-v1.json
    await exportOpenAPISpec({
      app,
      fileName: 'public-users-v1',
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
    } catch (cleanupError) {
      console.error('Error during cleanup:', cleanupError);
    }
  }
}

void main();
