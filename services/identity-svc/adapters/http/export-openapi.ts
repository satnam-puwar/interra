/* v8 ignore start */
import { createOpenApiServer, decorateWithContainer, registerIdentityRoutes } from './server';
import { exportOpenAPISpec } from '@intterra/http/openapi';
import type { IdentityServiceDIContainer } from '../../di';
import * as dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';
import { getOpenApiInfo, type ServiceConfig } from '@src/config';

// Load environment variables
const currentFilename = fileURLToPath(import.meta.url);
const currentDirname = path.dirname(currentFilename);
const serviceRoot = path.resolve(currentDirname, '..', '..');
const repoRoot = path.resolve(serviceRoot, '..', '..');
dotenv.config({ path: path.join(serviceRoot, '.env') });

async function main(): Promise<void> {
  let app: Awaited<ReturnType<typeof createOpenApiServer>> | undefined;

  try {
    console.log('Building Identity Service application...');

    // Load configuration
    const config = createServiceConfigStub();

    // Build the Fastify server (without starting it)
    app = await createOpenApiServer({ config });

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
    loginPolicyService: createServiceStub('loginPolicyService'),
    loginPolicyRepo: createServiceStub('loginPolicyRepo'),
    eventLogPublisher: createServiceStub('eventLogPublisher'),
    passwordValidationService: createServiceStub('passwordValidationService'),
    bulkUserService: createServiceStub('bulkUserService'),
    welcomeNotifier: createServiceStub('welcomeNotifier'),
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
    nodeMailer: {
      service: 'stub',
      email: '',
      password: '',
    },
    userActionId: 'stub-user-action-id',
  };
}
