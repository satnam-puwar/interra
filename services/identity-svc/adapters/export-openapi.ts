#!/usr/bin/env tsx
/**
 * Export OpenAPI specification for the Identity Service.
 *
 * This script builds the Fastify server (without starting it) and exports
 * the OpenAPI spec to a JSON file in the openapi/ directory.
 *
 * Note: This script requires a valid database connection and other services
 * configured in .env file to fully initialize the service. For CI/CD, ensure
 * the environment is properly configured before running this script.
 *
 * Usage:
 *   pnpm --filter @intterra/identity-svc openapi:export
 *   OR
 *   tsx services/identity-svc/adapters/export-openapi.ts
 */

import { createOpenApiServer, decorateWithContainer, registerIdentityRoutes } from '../adapters/http/server';
import { exportOpenAPISpec } from '@intterra/http/openapi';
import type { IdentityServiceDIContainer } from '../di';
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
    console.log('Building Identity Service application...');

    // Build the Fastify server (without starting it)
    app = await createOpenApiServer();
    const diContainer = createContainerStub();
    decorateWithContainer(app, diContainer);
    await registerIdentityRoutes(app);
    await app.ready();

    console.log('Exporting OpenAPI specification...');

    // Export the spec to dist/openapi/identity-svc.json
    exportOpenAPISpec({
      app,
      fileName: 'identity-svc',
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

function createContainerStub(): IdentityServiceDIContainer {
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
    externalUserService: createServiceStub('externalUserService'),
    externalAuthRepo: createServiceStub('externalAuthRepo'),
    entraUserService: createServiceStub('entraUserService'),
    entraAuthRepo: createServiceStub('entraAuthRepo'),
    tenantService: createServiceStub('tenantService'),
    userService: createServiceStub('userService'),
    groupService: createServiceStub('groupService'),
    roleService: createServiceStub('roleService'),
    authorizationService: createServiceStub('authorizationService'),
    authorizationManagementService: createServiceStub('authorizationManagementService'),
    moduleService: createServiceStub('moduleService'),
    userMfaService: createServiceStub('userMfaService'),
    staffService: createServiceStub('staffService'),
    passwordPolicy: createServiceStub('passwordPolicy'),
    defaultPasswordPolicy: createServiceStub('defaultPasswordPolicy'),
    termsAndConditionsService: createServiceStub('termsAndConditionsService'),
    invitationService: createServiceStub('invitationService'),
    notificationService: createServiceStub('notificationService'),
    staffTenantRepo: createServiceStub('staffTenantRepo'),
    user2FaService: createServiceStub('user2FaService'),
    eventLogPublisher: createServiceStub('eventLogPublisher'),
    passwordValidationService: createServiceStub('passwordValidationService'),
  };
}
