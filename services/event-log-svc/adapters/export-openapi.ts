#!/usr/bin/env tsx
/**
 * Export OpenAPI specification for the Event Log Service.
 *
 * This script builds the Fastify server (without starting it) and exports
 * the OpenAPI spec to a JSON file in the openapi/ directory.
 *
 * Note: This script requires a valid database connection and other services
 * configured in .env file to fully initialize the service. For CI/CD, ensure
 * the environment is properly configured before running this script.
 *
 * Usage:
 *   pnpm --filter @intterra/event-log-svc openapi:export
 *   OR
 *   tsx services/event-log-svc/adapters/export-openapi.ts
 */

import { createOpenApiServer, registerEventLogHttpRoutes } from '../adapters/http/server';
import { exportOpenAPISpec } from '@intterra/http/openapi';
import { getConfigFromEnvironment } from '../config/environment';
import type { EventLogServiceDIContainer } from '../di';
import * as dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';

// Load environment variables
const currentFilename = fileURLToPath(import.meta.url);
const currentDirname = path.dirname(currentFilename);
const serviceRoot = path.resolve(currentDirname, '..');
const repoRoot = path.resolve(serviceRoot, '..', '..');
dotenv.config({ path: path.join(serviceRoot, '.env') });

async function main(): Promise<void> {
  let app: Awaited<ReturnType<typeof createOpenApiServer>> | undefined;

  try {
    console.log('Building Event Log Service application...');

    // Load configuration
    const config = getConfigFromEnvironment();

    const container = createContainerStub();

    // Build the Fastify server (without starting it)
    app = await createOpenApiServer({ config });
    await registerEventLogHttpRoutes(app, { container });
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
    databaseService: createServiceStub('databaseService'),
    authorizationService: createServiceStub('authorizationService'),
    authorizationClient: createServiceStub('authorizationClient'),
    eventLogRepository: createServiceStub('eventLogRepository'),
    eventTypeRepository: createServiceStub('eventTypeRepository'),
    retentionPolicyRepository: createServiceStub('retentionPolicyRepository'),
    piiAccessLogRepository: createServiceStub('piiAccessLogRepository'),
    piiClassificationRuleRepository: createServiceStub('piiClassificationRuleRepository'),
    eventLogProcessingRepository: createServiceStub('eventLogProcessingRepository'),
    eventService: createServiceStub('eventService'),
    eventTypeService: createServiceStub('eventTypeService'),
    retentionPolicyService: createServiceStub('retentionPolicyService'),
    piiAccessLogService: createServiceStub('piiAccessLogService'),
    piiClassificationService: createServiceStub('piiClassificationService'),
    serviceBusConsumer: undefined,
  };
}
