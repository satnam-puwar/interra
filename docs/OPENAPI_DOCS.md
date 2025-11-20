# OpenAPI Documentation System

This document describes the unified OpenAPI documentation system for the Horizon Platform.

## Overview

The Horizon Platform uses **Pattern B** for OpenAPI documentation:
- Each service exports its own OpenAPI 3.1 specification
- Specs are stored in Azure Storage (not committed to git)
- A static docs app loads and displays specs using Scalar UI
- Everything is deployed automatically on merge to `dev`

## Architecture

```
┌─────────────────────────────────────────────────────────────┐
│  GitHub Repository                                          │
│                                                             │
│  ┌────────────┐  ┌────────────┐  ┌────────────┐          │
│  │ Service A  │  │ Service B  │  │ Service C  │ ... (6x) │
│  │ - Routes   │  │ - Routes   │  │ - Routes   │          │
│  │ - Schemas  │  │ - Schemas  │  │ - Schemas  │          │
│  │ - Export   │  │ - Export   │  │ - Export   │          │
│  │   Script   │  │   Script   │  │   Script   │          │
│  └─────┬──────┘  └─────┬──────┘  └─────┬──────┘          │
│        │                │                │                  │
│        └────────────────┴────────────────┘                  │
│                         │                                    │
│                         ▼                                    │
│           ┌──────────────────────────┐                     │
│           │  GitHub Actions Workflow  │                     │
│           │  (deploy-openapi-docs)    │                     │
│           └─────────┬────────────────┘                     │
└─────────────────────┼────────────────────────────────────┘
                      │
                      ▼
           ┌──────────────────────┐
           │   Azure Storage      │
           │                      │
           │  ┌────────────────┐ │
           │  │ openapi/       │ │  ← Blob container
           │  │ - service-a.json│ │
           │  │ - service-b.json│ │
           │  │ - service-c.json│ │
           │  └────────────────┘ │
           │                      │
           │  ┌────────────────┐ │
           │  │ $web/          │ │  ← Static website
           │  │ - index.html   │ │
           │  │ - assets/      │ │
           │  └────────────────┘ │
           └──────────┬───────────┘
                      │
                      ▼
           ┌──────────────────────┐
           │  Azure Frontdoor     │  ← CDN + Custom Domain
           │  docs.horizon.io     │
           └──────────────────────┘
```

## Services with OpenAPI Export

All services now support OpenAPI spec export:

| Service | Spec File | Description |
|---------|-----------|-------------|
| **attachment-svc** | `attachment-v1.json` | File attachments and metadata |
| **event-log-svc** | `event-log-v1.json` | Audit trail and compliance |
| **identity-svc** | `identity-v1.json` | Authentication and user management |
| **incident-svc** | `incident-v1.json` | Incident tracking and management |
| **public-users** | `public-users-v1.json` | Public user registration and profiles |
| **cad-svc** | `cad-v1.json` | Computer-Aided Dispatch integration |

## Developer Guide

### Exporting OpenAPI Specs Locally

Each service has an `openapi:export` script that generates its OpenAPI spec:

```bash
# Export a single service's spec
pnpm --filter @intterra/attachment-svc openapi:export

# Export all services' specs
pnpm openapi:export:all
```

Specs are generated in the root `openapi/` directory (git-ignored).

**Note**: Export scripts require a valid environment configuration (database, etc.). See each service's `.env.sample` for required variables.

### Running the Docs App Locally

1. **Export specs** (prerequisite):
   ```bash
   pnpm openapi:export:all
   ```

2. **Create symlink** for specs (one-time setup):
   ```bash
   cd apps/docs
   ln -s ../../openapi public/specs
   ```

3. **Install dependencies**:
   ```bash
   pnpm install
   ```

4. **Start dev server**:
   ```bash
   pnpm docs:dev
   # or from root
   pnpm --filter @intterra/docs dev
   ```

5. **Open** http://localhost:3100

The docs app will load specs from the local `openapi/` directory.

### Building the Docs App for Production

```bash
# Build with production spec URLs
VITE_AZURE_STORAGE_BASE_URL=https://yourstorageaccount.blob.core.windows.net/openapi \
pnpm docs:build

# Preview the production build
pnpm docs:preview
```

## CI/CD Workflow

### Automatic Deployment on Merge to Dev

When code is merged to `dev` branch:

1. **Detect Changes**: Workflow identifies which services have route/schema changes
2. **Export Specs**: Changed services export their OpenAPI specs in parallel
3. **Build Docs**: Static docs app is built with production config
4. **Upload to Azure**: 
   - Specs → `openapi` blob container
   - Docs → `$web` static website
5. **Purge CDN**: Frontdoor cache is cleared (if configured)

### Manual Workflow Trigger

You can manually trigger the workflow from GitHub Actions:
- **Force rebuild all specs**: Regenerates specs for all services regardless of changes

### Workflow Inputs

The workflow supports the following inputs:

| Input | Description | Default |
|-------|-------------|---------|
| `force_rebuild_all_specs` | Rebuild all service specs | `false` |

## Production Setup

### Azure Infrastructure Required

1. **Azure Storage Account**
   - Blob storage for OpenAPI specs
   - Static website hosting for docs app

2. **Azure Frontdoor** (optional but recommended)
   - CDN for faster global access
   - Custom domain and SSL certificate
   - Route configuration

3. **Service Principal**
   - For GitHub Actions authentication
   - Scoped to Storage Account
   - Uses OIDC (no secrets)

### Setup Instructions

Follow the comprehensive guide at:
📖 [.github/workflows/OPENAPI_DOCS_SETUP.md](../.github/workflows/OPENAPI_DOCS_SETUP.md)

The guide covers:
- Creating Azure Storage and containers
- Configuring static website hosting
- Setting up service principal
- Configuring GitHub Actions variables
- (Optional) Setting up Azure Frontdoor
- Testing and troubleshooting

### Required GitHub Variables

After following the setup guide, configure these variables in your GitHub repository:

| Variable | Description |
|----------|-------------|
| `DOCS_STORAGE_ACCOUNT` | Azure Storage account name |
| `DOCS_STORAGE_CONTAINER` | Container name for specs (default: `openapi`) |
| `AZURE_CLIENT_ID` | Service principal client ID |
| `AZURE_TENANT_ID` | Azure AD tenant ID |
| `AZURE_SUBSCRIPTION_ID` | Azure subscription ID |

## Docs App Features

### Multi-Service Support

The docs app allows switching between services from a single interface:
- Service selector buttons at the top
- Each service loads its own OpenAPI spec
- Clean, modern UI with Scalar

### Authentication Testing

The docs app is configured for Bearer token authentication:
1. Click "Authorize" in the API reference
2. Enter your JWT token
3. Test authenticated endpoints directly from the docs

### Environment-Aware

The app detects its environment:
- **Development**: Loads specs from local `public/specs/` directory
- **Production**: Loads specs from Azure Storage blob container

## Extending the System

### Adding a New Service

To add OpenAPI docs for a new service:

1. **Create export script** in `services/{new-service}/scripts/export-openapi.ts`
   ```typescript
   import { buildServer } from '../adapters/http/server';
   import { exportOpenAPISpec } from '@intterra/http/openapi';
   
   // ... implement export logic (see existing services for reference)
   ```

2. **Add npm script** to `services/{new-service}/package.json`
   ```json
   {
     "scripts": {
       "openapi:export": "tsx --tsconfig ./tsconfig.json scripts/export-openapi.ts"
     }
   }
   ```

3. **Add root script** to root `package.json`
   ```json
   {
     "scripts": {
       "openapi:export:new-service": "pnpm --filter @intterra/new-service openapi:export",
       "openapi:export:all": "... && pnpm run openapi:export:new-service"
     }
   }
   ```

4. **Update docs app** in `apps/docs/src/main.ts`
   ```typescript
   const services: Service[] = [
     // ... existing services
     {
       id: 'new-service',
       name: 'New Service',
       description: 'Description of new service',
       specFile: 'new-service-v1.json',
     },
   ];
   ```

5. **Update workflow** in `.github/workflows/deploy-openapi-docs.yml`
   ```yaml
   declare -A SERVICES=(
     # ... existing services
     ["new-service"]="new-service-v1.json"
   )
   ```

### Updating Service Routes/Schemas

When you add or modify routes in a service:

1. The changes are automatically detected by the CI workflow
2. The service's OpenAPI spec is regenerated
3. The new spec is uploaded to Azure Storage
4. The docs app automatically loads the updated spec (after CDN cache expires)

No manual intervention needed! 🎉

## Best Practices

### 1. Use Meaningful Schema Descriptions

Add descriptions to your TypeBox schemas:

```typescript
const UserSchema = Type.Object({
  id: Type.String({ 
    format: 'uuid',
    description: 'Unique identifier for the user'
  }),
  email: Type.String({ 
    format: 'email',
    description: 'User email address'
  }),
});
```

### 2. Document Route Operations

Add comprehensive metadata to your Fastify routes:

```typescript
fastify.route({
  method: 'POST',
  url: '/users',
  schema: {
    tags: ['Users'],
    summary: 'Create a new user',
    description: 'Creates a new user account with the provided information',
    security: [{ bearerAuth: [] }],
    body: CreateUserSchema,
    response: {
      201: UserResponseSchema,
      400: errorResponseSchemas[400],
      401: errorResponseSchemas[401],
    },
  },
  handler: async (req, reply) => { /* ... */ },
});
```

### 3. Group Related Endpoints with Tags

Use consistent tags across related endpoints:

```typescript
schema: {
  tags: ['Users'],  // ← Groups all user-related endpoints
  // ...
}
```

### 4. Define Reusable Schemas

Create shared schemas in `features/schemas/` for consistency:

```typescript
// features/schemas/error.schema.ts
export const errorResponseSchemas = {
  400: BadRequestSchema,
  401: UnauthorizedSchema,
  403: ForbiddenSchema,
  404: NotFoundSchema,
  500: InternalServerErrorSchema,
};
```

### 5. Keep Specs Up to Date

Export specs regularly during development:

```bash
# After making route changes
pnpm --filter @intterra/your-service openapi:export
pnpm docs:dev  # Preview changes
```

## Troubleshooting

### Spec Export Fails

**Symptom**: `pnpm openapi:export` fails with database connection error

**Solution**: Ensure all required environment variables are set in your service's `.env` file. The export script needs to build the Fastify server, which requires database configuration.

```bash
# Copy sample and fill in values
cp services/your-service/.env.sample services/your-service/.env
# Edit .env with your local database credentials
```

### Docs App Shows 404

**Symptom**: "Failed to load service documentation"

**Solution**: 
1. Ensure specs are exported: `pnpm openapi:export:all`
2. Verify symlink exists: `ls -la apps/docs/public/specs`
3. Check browser console for specific error
4. Restart dev server: `pnpm docs:dev`

### Specs Not Loading in Production

**Symptom**: Docs app works locally but not in production

**Solution**:
1. Verify specs are uploaded to Azure Storage
2. Check CORS is configured on storage account
3. Verify `VITE_AZURE_STORAGE_BASE_URL` matches your storage account
4. Check browser console for CORS errors

## Cost Considerations

Typical monthly costs for the docs infrastructure:

- **Azure Storage**: < $5 (storage + transactions)
- **Azure Frontdoor**: ~$35 (Standard tier)
- **Data Transfer**: Variable based on usage

**Total**: Estimated < $50/month for typical usage

## Security

### Public Access

- OpenAPI specs are publicly accessible (by design)
- Docs app is publicly accessible
- No sensitive data should be in specs

### Authentication

- Specs document authentication requirements
- Actual authentication enforced by services, not docs
- JWT tokens can be tested in docs app but are not stored

### Secrets

- No secrets in specs
- No secrets in docs app
- Service principal uses OIDC (no stored secrets in GitHub)

## Additional Resources

- [Scalar Documentation](https://github.com/scalar/scalar)
- [Fastify Swagger Plugin](https://github.com/fastify/fastify-swagger)
- [TypeBox](https://github.com/sinclairzx81/typebox)
- [Azure Static Web Apps](https://learn.microsoft.com/en-us/azure/static-web-apps/)
- [Azure Frontdoor](https://learn.microsoft.com/en-us/azure/frontdoor/)

## Support

For questions or issues:
1. Check this documentation
2. Review existing service implementations
3. Contact the platform team
