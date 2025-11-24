# Fetch From Database Activity

## Overview

The `fetchFromDatabase` Temporal activity fetches data from external databases to be used in ETL workflows. It supports multiple database types and can execute either SQL queries or stored procedures.

## Integration Profile Schema

The activity uses the integration profile's `dbConfig` field, which is stored as JSONB in the database and automatically encrypted/decrypted by the repository layer.

### Database Configuration Schema

```typescript
interface DatabaseConfig {
  dbType: 'postgresql' | 'mysql' | 'mssql' | 'oracle';
  host: string;
  port: number;
  database: string;
  username: string;
  password: string; // Automatically encrypted when stored, decrypted when loaded
  query?: string; // SQL query to execute
  storedProcedure?: string; // Stored procedure to call
  schema?: string; // Database schema (optional)
  ssl?: boolean; // Enable SSL connection (optional)
}
```

### Validation Rules

- **Either** `query` **OR** `storedProcedure` must be provided (not both)
- Password is automatically encrypted before storing in the database
- Password is automatically decrypted when loading from the database

### Storage in Database

The `dbConfig` is stored in the `integration_profiles` table:

```sql
CREATE TABLE "etl"."integration_profiles" (
  ...
  db_config JSONB,
  ...
);
```

### Encryption Flow

```
┌─────────────────────────────────────────────────────────────────────┐
│                     Integration Profile Lifecycle                    │
└─────────────────────────────────────────────────────────────────────┘

1. CREATE/UPDATE (via API)
   ┌──────────────────────┐
   │  User sends request  │
   │  with dbConfig       │
   │  (plain password)    │
   └──────────┬───────────┘
              │
              ▼
   ┌──────────────────────┐
   │  Repository          │
   │  encrypts password   │
   │  using AES-256-GCM   │
   └──────────┬───────────┘
              │
              ▼
   ┌──────────────────────┐
   │  Store in DB         │
   │  as JSONB            │
   └──────────────────────┘

2. READ (via API or Workflow)
   ┌──────────────────────┐
   │  Load from DB        │
   └──────────┬───────────┘
              │
              ▼
   ┌──────────────────────┐
   │  Repository          │
   │  decrypts password   │
   └──────────┬───────────┘
              │
              ▼
   ┌──────────────────────┐
   │  Return decrypted    │
   │  config to caller    │
   └──────────────────────┘

3. WORKFLOW EXECUTION
   ┌──────────────────────┐
   │  Profile entity      │
   │  getWorkflowConfig() │
   │  (password already   │
   │   decrypted)         │
   └──────────┬───────────┘
              │
              ▼
   ┌──────────────────────┐
   │  Workflow passes     │
   │  decrypted config to │
   │  activity            │
   └──────────┬───────────┘
              │
              ▼
   ┌──────────────────────┐
   │  Activity uses       │
   │  decrypted password  │
   │  to connect to       │
   │  external database   │
   └──────────────────────┘
```

## Supported Databases

### Currently Implemented

#### PostgreSQL ✅

Fully implemented using the `pg` library.

**Features:**
- SQL query execution
- Stored procedure calls
- SSL support
- Connection pooling
- Query timeouts (5 minutes)
- Connection timeouts (10 seconds)

**Example Configuration:**

```typescript
// SQL Query
{
  dbType: 'postgresql',
  host: 'dev-pg-1',
  port: 5432,
  database: 'incident',
  username: 'local-admin',
  password: 'local-dev',
  query: `
    SELECT 
      id, name, description, created_at
    FROM incidents
    WHERE updated_at > NOW() - INTERVAL '1 hour'
    LIMIT 100
  `,
  schema: 'public',
  ssl: false
}

// Stored Procedure
{
  dbType: 'postgresql',
  host: 'dev-pg-1',
  port: 5432,
  database: 'incident',
  username: 'local-admin',
  password: 'local-dev',
  storedProcedure: 'get_recent_incidents',
  schema: 'public',
  ssl: false
}
```

### Planned Support

#### MySQL ⏳
Status: Not yet implemented
Required package: `mysql2`

#### Microsoft SQL Server (MSSQL) ⏳
Status: Not yet implemented
Required package: `tedious`

#### Oracle ⏳
Status: Not yet implemented
Required package: `oracledb`

## Activity Interface

### Input

```typescript
interface DatabaseFetchConfig {
  dbType: 'postgresql' | 'mysql' | 'mssql' | 'oracle';
  host: string;
  port: number;
  database: string;
  username: string;
  password: string; // Must be decrypted
  query?: string;
  storedProcedure?: string;
  schema?: string;
  ssl?: boolean;
}
```

### Output

```typescript
interface DatabaseFetchResult {
  success: boolean;
  data: Record<string, unknown>[];
  recordCount: number;
  error?: string;
}
```

## Usage in Workflows

The activity is used in the `cloudPullWorkflow`:

```typescript
const fetchResult = await fetchFromDatabase(
  input.dataSourceConfig as DatabaseFetchConfig
);

if (!fetchResult.success) {
  // Handle error
  return {
    success: false,
    errors: [fetchResult.error]
  };
}

// Process fetched data
const data = fetchResult.data;
```

## PostgreSQL Implementation Details

### Connection Configuration

```typescript
const client = new pg.Client({
  host: config.host,
  port: config.port,
  database: config.database,
  user: config.username,
  password: config.password,
  ssl: config.ssl ? { rejectUnauthorized: false } : false,
  connectionTimeoutMillis: 10000,
  query_timeout: 300000, // 5 minutes
});
```

### Query Execution

#### Direct SQL Query

```typescript
const result = await client.query(config.query);
return result.rows;
```

#### Stored Procedure

PostgreSQL stored procedures are called using either:

1. **CALL statement** (for procedures that modify data):
   ```typescript
   const procQuery = config.storedProcedure.toLowerCase().startsWith('call ')
     ? config.storedProcedure
     : `CALL ${config.schema}.${config.storedProcedure}()`;
   ```

2. **SELECT statement** (for functions that return data):
   ```typescript
   const procQuery = `SELECT * FROM ${config.schema}.${config.storedProcedure}()`;
   ```

### Error Handling

- Connection errors are caught and returned in the result
- Query errors are logged with context
- Connections are always closed in a `finally` block
- Temporal's retry policy handles transient failures

### Retry Configuration

From `cloud-pull.workflow.ts`:

```typescript
{
  startToCloseTimeout: '10 minutes',
  retry: {
    initialInterval: '2s',
    backoffCoefficient: 2,
    maximumInterval: '1m',
    maximumAttempts: 3,
  },
}
```

## Testing

### Manual Testing

Use the seed script to create test integration profiles:

```bash
pnpm seed:integration-profiles
```

This creates several test database profiles including:
- "Test DB Pull - Local ODS" (SQL query)
- "Test DB Pull - Stored Procedure"
- "Incident DB - Direct Query"
- "Incident DB - Stored Procedure"

### Triggering a Workflow

```bash
curl -X POST "http://localhost:3010/integration-profiles/{PROFILE_ID}/trigger" \
  -H "x-tenant-id: 09260c17-f601-4ae6-93d2-a37fb2d61841" \
  -H "Authorization: Bearer {TOKEN}"
```

### Monitoring

1. **Temporal UI**: http://localhost:8233
   - View workflow execution status
   - See activity logs
   - Check retry attempts

2. **Activity Logs**: The activity logs include:
   - Database type and connection details
   - Query/stored procedure executed
   - Record count fetched
   - Error messages with stack traces

## Security Considerations

1. **Password Encryption**: 
   - Passwords are encrypted using AES-256-GCM
   - Encryption key is stored in environment variable `ENCRYPTION_KEY`
   - Never log passwords in plaintext

2. **SSL Connections**:
   - SSL is optional but recommended for production
   - Set `ssl: true` in dbConfig for encrypted connections

3. **Connection Timeouts**:
   - Connection timeout: 10 seconds
   - Query timeout: 5 minutes
   - Prevents hanging connections

4. **Query Safety**:
   - No query validation is performed (trust external database)
   - Use stored procedures for safer parameterized queries
   - Consider implementing query whitelisting for production

## Extending to Other Databases

To add support for MySQL, MSSQL, or Oracle:

1. **Install the package**:
   ```bash
   pnpm add mysql2  # for MySQL
   pnpm add tedious  # for MSSQL
   pnpm add oracledb  # for Oracle
   ```

2. **Implement the fetch function**:
   ```typescript
   async function fetchFromMySQL(config: DatabaseFetchConfig): Promise<Record<string, unknown>[]> {
     // Import the library
     const mysql = await import('mysql2/promise');
     
     // Create connection
     const connection = await mysql.createConnection({
       host: config.host,
       port: config.port,
       database: config.database,
       user: config.username,
       password: config.password,
     });
     
     try {
       // Execute query or stored procedure
       const [rows] = await connection.execute(config.query || `CALL ${config.storedProcedure}()`);
       return rows as Record<string, unknown>[];
     } finally {
       await connection.end();
     }
   }
   ```

3. **Update the switch statement** in `fetchDatabaseData()` to call your function.

4. **Test thoroughly** with your database setup.

## Common Issues and Solutions

### Issue: Connection Refused

**Cause**: Database is not accessible from the Temporal worker container.

**Solution**: 
- Verify database host is reachable
- Check firewall rules
- Use correct hostname (e.g., `dev-pg-1` instead of `localhost` in Docker)

### Issue: Authentication Failed

**Cause**: Incorrect credentials or password encryption/decryption issue.

**Solution**:
- Verify credentials in the integration profile
- Check `ENCRYPTION_KEY` environment variable is consistent
- Test connection manually using `psql` or database client

### Issue: Query Timeout

**Cause**: Query takes longer than 5 minutes.

**Solution**:
- Optimize the query
- Add indexes to the database
- Reduce the data volume (add WHERE clauses)
- Consider pagination for large datasets

### Issue: SSL Connection Error

**Cause**: Database requires SSL but config has `ssl: false`, or vice versa.

**Solution**:
- Match SSL setting to database requirements
- For self-signed certificates, use `{ rejectUnauthorized: false }`

## Related Files

- **Activity Implementation**: `infrastructure/temporal/activities/extract/fetch-from-database.activity.ts`
- **Workflow**: `infrastructure/temporal/workflows/cloud-pull.workflow.ts`
- **Integration Profile Entity**: `domain/entities/integration-profile.entity.ts`
- **Integration Profile Repository**: `infrastructure/repositories/integration-profile.repo.pg.ts`
- **Encryption Utilities**: `infrastructure/utils/encryption.ts`
- **Configuration Schema**: `domain/schemas/data-source.schemas.ts`
- **Database Migration**: `infrastructure/database/migrations/V20251120.3__create_integration_profiles_table.sql`
- **Seed Script**: `seed-integration-profiles.ts`
- **Manual Testing Guide**: `MANUAL_TESTING_PLAN.md`

