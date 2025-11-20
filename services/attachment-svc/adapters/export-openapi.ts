#!/usr/bin/env tsx
/**
 * Export OpenAPI specification for the Attachment Service.
 *
 * This script builds the Fastify server (without starting it) and exports
 * the OpenAPI spec to a JSON file in the openapi/ directory.
 *
 * Note: This script requires a valid database connection and other services
 * configured in .env file to fully initialize the service. For CI/CD, ensure
 * the environment is properly configured before running this script.
 *
 * Usage:
 *   pnpm --filter @intterra/attachment-svc openapi:export
 *   OR
 *   tsx services/attachment-svc/adapters/export-openapi.ts
 */

import type { IUrlGenerator } from '@domain/interfaces';
import { createOpenApiServer, registerAttachmentRoutes } from '@adapters/http/server';
import { exportOpenAPISpec } from '@intterra/http/openapi';
import type { Ctx } from '@intterra/event-log';
import { Mediator } from '@intterra/mediator';
import { getConfigFromEnvironment } from '@src/config';
import type { AttachmentServiceMediator } from '@src/bootstrap';
import type { UseCaseKey, UseCaseMap } from '@src/features/use-cases';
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
    console.log('Building Attachment Service application...');

    // Load configuration
    const config = getConfigFromEnvironment();

    const mediator = createMediatorStub();
    const urlGenerator = createUrlGeneratorStub();

    // Build the Fastify server (without starting it)
    app = await createOpenApiServer({ config });
    await registerAttachmentRoutes(app, { mediator, urlGenerator });
    await app.ready();

    console.log('Exporting OpenAPI specification...');

    // Export the spec to dist/openapi/attachment-svc.json
    exportOpenAPISpec({
      app,
      fileName: 'attachment-svc',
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

function createMediatorStub(): AttachmentServiceMediator {
  return new Mediator<Ctx, UseCaseKey, UseCaseMap>({
    useCases: [],
  });
}

function createUrlGeneratorStub(): IUrlGenerator {
  return {
    async generateAttachmentDownloadUrl(
      ..._args: Parameters<IUrlGenerator['generateAttachmentDownloadUrl']>
    ): Promise<never> {
      await Promise.resolve();
      throw new Error('URL generation is not available when exporting OpenAPI specs.');
    },
  };
}
