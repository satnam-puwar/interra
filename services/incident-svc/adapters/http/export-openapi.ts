/* v8 ignore start */

import { exportOpenAPISpec } from '@intterra/http/openapi';
import { getOpenApiInfo, type ServiceConfig } from 'config';
import * as dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';
import type { IncidentServiceDIContainer } from '../../di';
import { createOpenApiServer, decorateWithContainer, registerIncidentRoutes } from './server';

// Load environment variables
const currentFilename = fileURLToPath(import.meta.url);
const currentDirname = path.dirname(currentFilename);
const serviceRoot = path.resolve(currentDirname, '..', '..');
const repoRoot = path.resolve(serviceRoot, '..', '..');
dotenv.config({ path: path.join(serviceRoot, '.env') });

async function main(): Promise<void> {
  let app: Awaited<ReturnType<typeof createOpenApiServer>> | undefined;

  try {
    console.log('Building Incident Service application...');

    // Load configuration
    const config = createServiceConfigStub();

    // Build the Fastify server (without starting it)
    app = await createOpenApiServer({ config });
    const diContainer = createContainerStub();
    decorateWithContainer(app, diContainer);
    await registerIncidentRoutes(app);
    await app.ready();

    console.log('Exporting OpenAPI specification...');

    // Export the spec to dist/openapi/incident-svc.json
    exportOpenAPISpec({
      app,
      fileName: 'incident-svc',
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

function createContainerStub(): IncidentServiceDIContainer {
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
    authorizationService: createServiceStub('authorizationService'),
    authorizationManagementService: createServiceStub('authorizationManagementService'),
    commandTeamRepository: createServiceStub('commandTeamRepository'),
    commandTeamService: createServiceStub('commandTeamService'),
    incidentTypeRepository: createServiceStub('incidentTypeRepository'),
    incidentTypeService: createServiceStub('incidentTypeService'),
    incidentStatusRepository: createServiceStub('incidentStatusRepository'),
    incidentStatusService: createServiceStub('incidentStatusService'),
    agencyRepository: createServiceStub('agencyRepository'),
    agencyService: createServiceStub('agencyService'),
    causeOfFireRepository: createServiceStub('causeOfFireRepository'),
    causeOfFireService: createServiceStub('causeOfFireService'),
    countyRepository: createServiceStub('countyRepository'),
    countyService: createServiceStub('countyService'),
    incidentRepository: createServiceStub('incidentRepository'),
    incidentService: createServiceStub('incidentService'),
    perimeterRepository: createServiceStub('perimeterRepository'),
    wildfireMetadataRepository: createServiceStub('wildfireMetadataRepository'),
    resourceUrlRepository: createServiceStub('resourceUrlRepository'),
    eventPublisher: createServiceStub('eventPublisher'),
    incidentPublisher: createServiceStub('incidentPublisher'),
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
    incidentServiceBus: {
      connectionString: '',
      topicName: '',
    },
  };
}
