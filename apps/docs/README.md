# Horizon Platform API Documentation

A unified documentation site for all Horizon Platform microservices. This app loads OpenAPI specs for each service and displays them using [Scalar](https://github.com/scalar/scalar), a modern OpenAPI documentation UI.

## Features

- **Multi-Service Support**: Switch between different service APIs from a single interface
- **Modern UI**: Clean, responsive design with Scalar API reference
- **Environment-Aware**: Loads specs from local files in development, Azure Storage in production
- **Bearer Authentication**: Configured for JWT authentication testing

## Development

### Prerequisites

- Node.js 22+
- pnpm

### Setup

1. Install dependencies:
   ```bash
   pnpm install
   ```

2. Generate OpenAPI specs for all services:
   ```bash
   # From the repository root
   pnpm openapi:export:all
   ```

3. Create a symlink to the specs (for development):
   ```bash
   # From apps/docs directory
   ln -s ../../openapi public/specs
   ```

4. Start the development server:
   ```bash
   pnpm dev
   ```

5. Open http://localhost:3100 in your browser

### Environment Variables

Create a `.env` file based on `.env.example`:

```env
# For production builds - Azure Storage URL for OpenAPI specs
VITE_AZURE_STORAGE_BASE_URL=https://yourstorageaccount.blob.core.windows.net/openapi
```

## Building for Production

```bash
pnpm build
```

The built files will be in the `dist/` directory, ready to be deployed to Azure Storage.

## Deployment

The static site is deployed to Azure Storage behind Azure Frontdoor:

1. OpenAPI specs are uploaded to Azure Storage container: `openapi/`
2. Static site files are uploaded to Azure Storage static website: `$web/`
3. Azure Frontdoor serves both the site and specs with CDN

See the CI/CD workflows in `.github/workflows/` for automated deployment on merge to `dev` branch.

## Service Specs

The app loads specs for the following services:

- **Attachment Service** (`attachment-v1.json`) - File attachments and metadata
- **Event Log Service** (`event-log-v1.json`) - Audit trail and compliance
- **Identity Service** (`identity-v1.json`) - Authentication and user management
- **Incident Service** (`incident-v1.json`) - Incident tracking and management
- **Public Users Service** (`public-users-v1.json`) - Public user registration and profiles
- **CAD Service** (`cad-v1.json`) - Computer-Aided Dispatch integration

## Architecture

### Development Mode

```
apps/docs (dev server)
  └─> loads specs from /public/specs/ (symlink to ../../openapi/)
      └─> services export specs to ../../openapi/
```

### Production Mode

```
Azure Storage ($web container)
  └─> static HTML/JS/CSS
      └─> loads specs from Azure Storage (openapi container)
          └─> CI uploads specs on service changes
```

## Technology Stack

- **Vite**: Build tool and dev server
- **TypeScript**: Type-safe code
- **Scalar**: OpenAPI documentation UI
- **Azure Storage**: Static hosting (production)
- **Azure Frontdoor**: CDN and routing (production)
