# ETL Service Scripts

This directory contains utility scripts for the ETL service.

## Available Scripts

### cleanup-temporal.ts

Cleanup script for removing Temporal workflows and schedules.

**Usage:**
```bash
cd services/etl-svc
pnpm temporal:cleanup
```

**Features:**
- Delete all Temporal schedules
- Cancel or terminate running workflows
- Dry-run mode to preview changes
- Selective cleanup (schedules-only or workflows-only)
- Environment variable configuration

**Documentation:** See [TEMPORAL_CLEANUP.md](./TEMPORAL_CLEANUP.md) for detailed usage instructions.

**Quick Examples:**
```bash
# Preview what would be deleted
pnpm temporal:cleanup -- --dry-run

# Delete only schedules
pnpm temporal:cleanup -- --schedules-only

# Delete only workflows
pnpm temporal:cleanup -- --workflows-only

# Show help
pnpm temporal:cleanup -- --help
```

## Adding New Scripts

When adding new scripts to this directory:

1. Use TypeScript (`.ts` extension)
2. Add executable shebang: `#!/usr/bin/env tsx`
3. Make file executable: `chmod +x scripts/your-script.ts`
4. Add script entry to `package.json`
5. Document usage in this README
6. Consider creating detailed docs for complex scripts

## Environment Variables

Scripts may use these environment variables:

| Variable | Description | Default |
|----------|-------------|---------|
| `TEMPORAL_ADDRESS` | Temporal server address | `localhost:7233` |
| `TEMPORAL_NAMESPACE` | Temporal namespace | `default` |
| `DATABASE_URL` | PostgreSQL connection string | - |

See individual script documentation for specific requirements.
