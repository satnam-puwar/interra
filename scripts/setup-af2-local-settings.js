import fs from 'node:fs';

// Usage: node scripts/setup-af2-local-settings.js <file> <ehConn> <hub> <useCosmos> <cosmosConnStr>
const [, , file, ehConn, hub, useCosmosArg, cosmosConnStrArg] = process.argv;

if (!file || !ehConn || !hub) {
  console.error('[error] setup-af2-local-settings: missing required args <file> <ehConn> <hub>');
  process.exit(1);
}

const useCosmos = String(useCosmosArg || '').toLowerCase() === 'true';
const cosmosConnStr = cosmosConnStrArg || '';

let json;
try {
  const raw = fs.readFileSync(file, 'utf8');
  json = JSON.parse(raw);
} catch (err) {
  console.error(
    `[error] setup-af2-local-settings: failed to read/parse ${file}: ${err && err.message ? err.message : String(err)}`,
  );
  process.exit(1);
}
json.Values ||= {};

// Core EH values
json.Values.EH_CONN = ehConn;
json.Values.EH_LOCATIONS = hub;
json.Values.EH_CONSUMER_GROUP =
  process.env.EH_CONSUMER_GROUP || json.Values.EH_CONSUMER_GROUP || '$Default';
if (json.Values['AzureWebJobs.locationProcessor.Disabled']) {
  delete json.Values['AzureWebJobs.locationProcessor.Disabled'];
}

if (useCosmos) {
  // Enable Cosmos: remove skip flag
  if (json.Values.SKIP_COSMOS_VERIFY) delete json.Values.SKIP_COSMOS_VERIFY;

  // Prefer provided argument, fallback to existing local.settings value
  let conn = cosmosConnStr || json.Values.COSMOS_CONNECTION_STRING || '';
  if (conn && !conn.includes('dummy')) {
    // Persist normalized connection string for completeness
    json.Values.COSMOS_CONNECTION_STRING = conn.trim();
    // Case-insensitive parsing
    const parts = conn.split(';').reduce((acc, part) => {
      const idx = part.indexOf('=');
      if (idx <= 0) return acc;
      const key = part.slice(0, idx).trim().toLowerCase();
      const val = part.slice(idx + 1).trim();
      if (key && val) acc[key] = val;
      return acc;
    }, {});
    const endpoint = parts['accountendpoint'] || parts['endpoint'];
    const key = parts['accountkey'] || parts['key'];
    if (endpoint) json.Values.COSMOS_ENDPOINT = endpoint;
    if (key) json.Values.COSMOS_KEY = key;
    // Unified default DB name
    json.Values.COSMOS_DB = json.Values.COSMOS_DB || 'cosnosdb-pub';
    json.Values.COSMOS_AUTO_PROVISION = json.Values.COSMOS_AUTO_PROVISION || 'false';
  } else {
    console.warn(
      '[warn] setup-af2-local-settings: No valid Cosmos connection string found; Cosmos operations may fail.',
    );
  }
} else {
  // Disable Cosmos verification and provide dummy values so DI validation passes
  json.Values.SKIP_COSMOS_VERIFY = 'true';
  json.Values.COSMOS_ENDPOINT =
    json.Values.COSMOS_ENDPOINT || 'https://dummy.documents.azure.com:443/';
  json.Values.COSMOS_KEY = json.Values.COSMOS_KEY || 'dummy-key';
  json.Values.COSMOS_DB = json.Values.COSMOS_DB || 'dummy-db';
}

// Ensure storage for Event Hub checkpoints
json.Values.AzureWebJobsStorage = json.Values.AzureWebJobsStorage || 'UseDevelopmentStorage=true';

try {
  fs.writeFileSync(file, JSON.stringify(json, null, 2));
} catch (err) {
  console.error(
    '[error] setup-af2-local-settings: Failed to write',
    file,
    err && err.message ? err.message : String(err),
  );
  process.exit(1);
}
console.log('[info] setup-af2-local-settings: Updated', file);
