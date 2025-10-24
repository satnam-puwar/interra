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

function redactFull(s: string): string {
  return s ? '[REDACTED]' : s;
}

function redactTail(s: string): string {
  if (!s) return s as unknown as string;
  return s.length > 4 ? `***REDACTED***${s.slice(-4)}` : '[REDACTED]';
}

function main() {
  const args = process.argv.slice(2);
  const settingsPath = args[0];
  const redact = (process.env.REDACT ?? '').toLowerCase() === 'true' || args.includes('--redact');
  if (!settingsPath) {
    console.error('Usage: extract-cosmos-config.ts <path to local.settings.json> [--redact]');
    process.exit(2);
  }

  let json: Settings = {};
  try {
    json = JSON.parse(readFileSync(settingsPath, 'utf8')) as Settings;
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error(`[extract-cosmos-config] Failed to read/parse ${settingsPath}: ${msg}`);
    // Fail fast to avoid continuing with an empty config
    process.exit(1);
  }

  const vals = json.Values ?? {};
  let connectionString = vals.COSMOS_CONNECTION_STRING ?? '';
  let endpoint = vals.COSMOS_ENDPOINT ?? '';
  let key = vals.COSMOS_KEY ?? '';
  const db = vals.COSMOS_DB ?? 'cosnodb-pub';

  if (connectionString && (!endpoint || !key)) {
    const parts = parseConnString(connectionString);
    // Common Cosmos keys in connection string
    if (!endpoint) endpoint = parts['accountendpoint'] || parts['endpoint'] || '';
    if (!key) key = parts['accountkey'] || parts['key'] || '';
  }

  const out = {
    connectionString: redact ? redactFull(connectionString) : connectionString,
    endpoint,
    key: redact ? redactTail(key) : key,
    db,
  };
  process.stdout.write(JSON.stringify(out));
}

main();
