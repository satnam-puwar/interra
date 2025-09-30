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
];

// Get service from command line arguments
const serviceArg = process.argv.find(arg => arg.startsWith('--service='));
const serviceName = serviceArg ? serviceArg.split('=')[1] : 'identity-svc';

// Service configuration
const serviceConfig = {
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
};

const config = serviceConfig[serviceName];

if (!config) {
  console.error(`Unknown service: ${serviceName}`);
  console.error(`Available services: ${Object.keys(serviceConfig).join(', ')}`);
  process.exit(1);
}

build({
  entryPoints: [config.entryPoint],
  bundle: true,
  platform: 'node',
  outfile: config.outfile,
  target: 'node22',
  format: 'cjs',
  sourcemap: true,
  tsconfig: config.tsconfig,
  external,
}).catch(err => {
  console.error(err);
  process.exit(1);
});
