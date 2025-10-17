import fs from 'node:fs'
import path from 'node:path'

const root = process.cwd()
const baseDir = path.join(root, 'services/proximity-alerts/adapters/azure-functions/af2-location-processor')
const localSettingsPath = path.join(baseDir, 'local.settings.json')
const envPath = path.join(baseDir, '.env')

function toEnvLine(key: string, value: unknown): string {
  if (value === undefined || value === null) return ''
  const stringValue = typeof value === 'string' ? value : JSON.stringify(value)
  // Normalize newlines to literal \n, then escape backslashes and double quotes, and wrap in quotes
  const normalized = String(stringValue).replace(/\r?\n/g, '\\n')
  const escaped = normalized
    .replace(/\\/g, '\\\\') // escape backslashes
    .replace(/"/g, '\\"') // escape double quotes
  return `${key}="${escaped}"`
}

try {
  const raw = fs.readFileSync(localSettingsPath, 'utf8')
  const json = JSON.parse(raw) as { Values?: Record<string, unknown> }
  const values = json?.Values ?? {}
  const lines = Object.entries(values)
    .filter(([k]) => !k.startsWith('AzureWebJobs'))
    .map(([k, v]) => toEnvLine(k, v))
    .filter(Boolean)

  fs.writeFileSync(envPath, lines.join('\n') + '\n', 'utf8')
  console.log(`Wrote ${lines.length} entries to ${path.relative(root, envPath)}`)
} catch (err) {
  console.error('Failed to sync .env from local.settings.json:', err)
  process.exit(1)
}
