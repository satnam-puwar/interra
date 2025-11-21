/* v8 ignore start */

import { exportOpenAPISpec } from '@intterra/http/openapi';
import * as dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';
import { getOpenApiInfo, type ServiceConfig } from '@src/config';
import type { PublicUsersAPIDIContainer } from '@src/di';
import { createOpenApiServer, decorateWithContainer, registerPublicUserRoutes } from './server';

// Load environment variables
const currentFilename = fileURLToPath(import.meta.url);
const currentDirname = path.dirname(currentFilename);
const serviceRoot = path.resolve(currentDirname, '..', '..');
const repoRoot = path.resolve(serviceRoot, '..', '..');
dotenv.config({ path: path.join(serviceRoot, '.env') });

async function main(): Promise<void> {
  let app: Awaited<ReturnType<typeof createOpenApiServer>> | undefined;

  try {
    console.log('Building Public Users Service application...');

    // Load configuration
    const config = createServiceConfigStub();

    // Build the Fastify server (without starting it)
    app = await createOpenApiServer({ config });

    // Register routes with mocked dependencies
    const diContainer = createContainerStub();
    decorateWithContainer(app, diContainer);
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
    openApi: getOpenApiInfo(),
    androidAssetLinks: {
      packageName: '',
      sha256CertFingerprints: [],
    },
    appleAppSiteAssociation: {
      appIDs: [],
    },
  };
}
