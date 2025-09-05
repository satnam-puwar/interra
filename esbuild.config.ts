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

// build the identity service
build({
  entryPoints: ['services/identity-svc/main.ts'],
  bundle: true,
  platform: 'node',
  outfile: 'dist/identity-svc.cjs',
  target: 'node22',
  format: 'cjs',
  sourcemap: true,
  tsconfig: 'services/identity-svc/tsconfig.json',
  external,
}).catch(err => {
  console.error(err);
  process.exit(1);
});
