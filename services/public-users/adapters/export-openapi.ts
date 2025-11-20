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

import { createOpenApiServer, decorateWithContainer, registerPublicUserRoutes } from '../adapters/http/server';
import { exportOpenAPISpec } from '@intterra/http/openapi';
import { getConfigFromEnvironment } from '../config';
import type { PublicUsersAPIDIContainer } from '../di';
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
    console.log('Building Public Users Service application...');

    // Build the Fastify server (without starting it)
    app = await createOpenApiServer();
    const diContainer = createContainerStub();
    decorateWithContainer(app, diContainer);
    const config = getConfigFromEnvironment();
    await registerPublicUserRoutes(app, config);
    await app.ready();

    console.log('Exporting OpenAPI specification...');

    // Export the spec to dist/openapi/public-users.json
    exportOpenAPISpec({
      app,
      fileName: 'public-users',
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

function createContainerStub(): PublicUsersAPIDIContainer {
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
    userService: createServiceStub('userService'),
    otpService: createServiceStub('otpService'),
    googleAuthService: createServiceStub('googleAuthService'),
    firebaseAuthService: createServiceStub('firebaseAuthService'),
    externalAuthService: createServiceStub('externalAuthService'),
    policiesService: createServiceStub('policiesService'),
    locationService: createServiceStub('locationService'),
    registerUserUseCase: createServiceStub('registerUserUseCase'),
    cacheService: createServiceStub('cacheService'),
    notificationSettingsService: createServiceStub('notificationSettingsService'),
    pushNotificationDeviceService: createServiceStub('pushNotificationDeviceService'),
    authorizationService: createServiceStub('authorizationService'),
    locationEventPublisher: createServiceStub('locationEventPublisher'),
    locationUpdateService: createServiceStub('locationUpdateService'),
  };
}
