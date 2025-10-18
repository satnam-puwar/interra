// Extract Cosmos configuration from a local.settings.json file
// Usage: pnpm tsx extract-cosmos-config.ts /path/to/local.settings.json
// Outputs a JSON object: { connectionString, endpoint, key, db }

import { readFileSync } from 'node:fs';

type Settings = {
  Values?: Record<string, string | undefined>;
};

function parseConnString(cs: string | undefined): Record<string, string> {
  const map: Record<string, string> = {};
  if (!cs) return map;
  cs.split(';').forEach((part) => {
    const [rawK, ...rest] = part.split('=');
    if (!rawK) return;
    const v = rest.join('=');
    if (!v) return;
    map[rawK.trim().toLowerCase()] = v.trim();
  });
  return map;
}

function main() {
  const settingsPath = process.argv[2];
  if (!settingsPath) {
    console.error('Usage: extract-cosmos-config.ts <path to local.settings.json>');
    process.exit(2);
  }

  let json: Settings = {};
  try {
    json = JSON.parse(readFileSync(settingsPath, 'utf8')) as Settings;
  } catch (err: any) {
    console.error(`[extract-cosmos-config] Failed to read/parse ${settingsPath}: ${err?.message ?? String(err)}`);
    json = { Values: {} };
  }

  const vals = json.Values ?? {};
  let connectionString = vals.COSMOS_CONNECTION_STRING ?? '';
  let endpoint = vals.COSMOS_ENDPOINT ?? '';
  let key = vals.COSMOS_KEY ?? '';
  const db = vals.COSMOS_DB ?? 'prox';

  if (connectionString && (!endpoint || !key)) {
    const parts = parseConnString(connectionString);
    // Common Cosmos keys in connection string
    if (!endpoint) endpoint = parts['accountendpoint'] || parts['endpoint'] || '';
    if (!key) key = parts['accountkey'] || parts['key'] || '';
  }

  const out = { connectionString, endpoint, key, db };
  process.stdout.write(JSON.stringify(out));
}

main();
