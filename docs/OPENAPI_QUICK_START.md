# OpenAPI Documentation - Quick Start Guide

Quick reference for working with OpenAPI documentation in the Horizon Platform.

## 🚀 Quick Commands

```bash
# Export all service specs
pnpm openapi:export:all

# Export single service spec
pnpm --filter @intterra/attachment-svc openapi:export

# Run docs app locally
pnpm docs:dev

# Build docs app for production
pnpm docs:build

# Preview production build
pnpm docs:preview
```

## 📁 File Locations

| Item | Location |
|------|----------|
| Export utility | `lib/http/openapi/export-spec.ts` |
| Service export adapters | `services/{service}/adapters/export-openapi.ts` |
| Generated specs | `openapi/*.json` (git-ignored) |
| Docs app | `apps/docs/` |
| CI workflow | `.github/workflows/deploy-openapi-docs.yml` |
| Setup guide | `.github/workflows/OPENAPI_DOCS_SETUP.md` |
| Full docs | `docs/OPENAPI_DOCS.md` |

## 🔧 Local Development Setup

### First Time Setup

```bash
# 1. Install dependencies
pnpm install

# 2. Generate specs
pnpm openapi:export:all

# 3. Create symlink for docs app
cd apps/docs
ln -s ../../openapi public/specs
cd ../..

# 4. Start docs server
pnpm docs:dev
```

### Making Changes

```bash
# 1. Modify service routes/schemas
# Edit: services/your-service/features/**/*.route.ts

# 2. Regenerate spec
pnpm --filter @intterra/your-service openapi:export

# 3. View in docs (refresh browser)
# Docs server auto-reloads on spec changes
```

## 📝 Adding Documentation to Routes

### Minimal Example

```typescript
fastify.route({
  method: 'GET',
  url: '/users/:id',
  schema: {
    tags: ['Users'],
    summary: 'Get user by ID',
    params: Type.Object({
      id: Type.String({ format: 'uuid' }),
    }),
    response: {
      200: UserSchema,
      404: NotFoundSchema,
    },
  },
  handler: async (req, reply) => { /* ... */ },
});
```

### Complete Example

```typescript
fastify.route({
  method: 'POST',
  url: '/users',
  schema: {
    tags: ['Users'],
    summary: 'Create a new user',
    description: 'Creates a user account with the provided information. Requires authentication.',
    security: [{ bearerAuth: [] }],
    body: Type.Object({
      email: Type.String({ 
        format: 'email',
        description: 'User email address',
      }),
      name: Type.String({ 
        minLength: 1,
        description: 'User full name',
      }),
    }),
    response: {
      201: Type.Object({
        id: Type.String({ format: 'uuid' }),
        email: Type.String({ format: 'email' }),
        name: Type.String(),
      }),
      400: BadRequestSchema,
      401: UnauthorizedSchema,
      409: ConflictSchema,
    },
  },
  handler: async (req, reply) => { /* ... */ },
});
```

## 🎯 Common Tasks

### Test API from Docs

1. Open docs app: http://localhost:3100
2. Select your service
3. Click "Authorize" button
4. Enter JWT token
5. Try API calls directly in the UI

### Update Service API Docs

```bash
# 1. Edit routes/schemas
vim services/attachment-svc/features/attachments/create-attachment/create-attachment.route.ts

# 2. Export spec
pnpm --filter @intterra/attachment-svc openapi:export

# 3. View changes
pnpm docs:dev
```

### Add New Service to Docs

1. Create export script (copy from existing service)
2. Add to root package.json scripts
3. Update apps/docs/src/main.ts services array
4. Update workflow SERVICES mapping

## 🚢 Deployment

### Automatic (Recommended)

1. Merge changes to `dev` branch
2. CI automatically:
   - Detects changed services
   - Exports their specs
   - Builds docs app
   - Deploys to Azure Storage

### Manual Trigger

1. Go to GitHub Actions
2. Select "Deploy OpenAPI Docs" workflow
3. Click "Run workflow"
4. Optional: Check "force rebuild all specs"

## 🔍 Troubleshooting

| Problem | Solution |
|---------|----------|
| Export fails | Check `.env` file has all required variables |
| Docs 404 | Run `pnpm openapi:export:all` and verify symlink |
| Spec not updating | Clear browser cache, restart dev server |
| Can't test auth | Get JWT from identity service, click "Authorize" |

## 📚 Learn More

- Full documentation: [docs/OPENAPI_DOCS.md](./OPENAPI_DOCS.md)
- Azure setup: [.github/workflows/OPENAPI_DOCS_SETUP.md](../.github/workflows/OPENAPI_DOCS_SETUP.md)
- TypeBox docs: https://github.com/sinclairzx81/typebox
- Scalar UI: https://github.com/scalar/scalar

## 💡 Tips

- Use meaningful `tags` to group related endpoints
- Add `description` to schemas for better docs
- Include all possible response codes
- Document authentication requirements
- Export specs regularly during development
- Preview docs locally before committing

## 🎨 Customizing Docs App

### Change Theme

Edit `apps/docs/src/main.ts`:

```typescript
configuration: {
  theme: 'purple',  // or 'default', 'alternate', 'moon', 'solarized'
  // ...
}
```

### Add Service Logo

Add logo URL to service config in `apps/docs/src/main.ts`.

### Customize Styling

Edit `apps/docs/index.html` `<style>` section or add CSS files.

## 🔗 Quick Links

- Local docs: http://localhost:3100
- Production docs: https://docs.horizon.example.com
- Storage specs: https://{account}.blob.core.windows.net/openapi/
- GitHub Actions: https://github.com/{org}/{repo}/actions
