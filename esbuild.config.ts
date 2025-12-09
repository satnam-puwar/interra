import { build } from 'esbuild';

// excluded external dependencies that are not being used by
// casbin-basic-adapter
const external = [
  'better-sqlite3',
  'mysql2',
  'mysql',
  'sqlite3',
  'tedious',
  'oracledb',
  'pg-query-stream',
  '@azure/functions-core',
];

// Get service from command line arguments
const serviceArg = process.argv.find(arg => arg.startsWith('--service='));
const serviceName = serviceArg ? serviceArg.split('=')[1] : 'identity-svc';

// Service configuration
const serviceConfig = {
  'public-users': {
    entryPoint: 'services/public-users/main.ts',
    outfile: 'dist/public-users.cjs',
    tsconfig: 'services/public-users/tsconfig.json',
  },
  'identity-svc': {
    entryPoint: 'services/identity-svc/main.ts',
    outfile: 'dist/identity-svc.cjs',
    tsconfig: 'services/identity-svc/tsconfig.json',
  },
  'incident-svc': {
    entryPoint: 'services/incident-svc/main.ts',
    outfile: 'dist/incident-svc.cjs',
    tsconfig: 'services/incident-svc/tsconfig.json',
  },
  'event-log-svc': {
    entryPoint: 'services/event-log-svc/main.ts',
    outfile: 'dist/event-log-svc.cjs',
    tsconfig: 'services/event-log-svc/tsconfig.json',
  },
  'attachment-svc': {
    entryPoint: 'services/attachment-svc/main.ts',
    outfile: 'dist/attachment-svc.cjs',
    tsconfig: 'services/attachment-svc/tsconfig.json',
  },
  'proximity-alerts-af2-di': {
    entryPoint: 'services/proximity-alerts/di.ts',
    outfile: 'dist/proximity-alerts-af2-di.cjs',
    tsconfig: 'services/proximity-alerts/tsconfig.json',
  },
  'proximity-alerts-af2-func': {
    entryPoint: 'services/proximity-alerts/adapters/azure-functions/af2-location-processor/index.ts',
    outfile: 'dist/proximity-alerts-af2-func.cjs',
    tsconfig: 'services/proximity-alerts/tsconfig.json',
  },
  'proximity-alerts-af1-func': {
    entryPoint: 'services/proximity-alerts/adapters/azure-functions/af1-incident-processor/index.ts',
    outfile: 'dist/proximity-alerts-af1-func.cjs',
    tsconfig: 'services/proximity-alerts/tsconfig.json',
  },
  'cad-svc': {
    entryPoint: 'services/cad-svc/main.ts',
    outfile: 'dist/cad-svc.cjs',
    tsconfig: 'services/cad-svc/tsconfig.json',
  },
  'notification-svc': {
    entryPoint: 'services/notification-svc/main.ts',
    outfile: 'dist/notification-svc.cjs',
    tsconfig: 'services/notification-svc/tsconfig.json',
  },
} as const;

type ServiceName = keyof typeof serviceConfig;
const typedServiceName = serviceName as ServiceName;

const config = serviceConfig[typedServiceName];

if (!config) {
  console.error(`Unknown service: ${serviceName}`);
  process.exit(1);
}

// build the service
build({
  entryPoints: [config.entryPoint],
  bundle: true,
  platform: 'node',
  outfile: config.outfile,
  target: 'node24',
  format: 'cjs',
  sourcemap: true,
  tsconfig: config.tsconfig,
  external,
}).catch(err => {
  console.error(err);
  process.exit(1);
});
