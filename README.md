# Horizon Platform

A modular, domain-driven monorepo for building scalable backend services with TypeScript, Fastify, and PostgreSQL. The project is organized for clear separation of concerns, testability, and maintainability.

---

## Monorepo Structure

- **data/**: Data-related utilities or seed data (if any).
- **lib/**: Shared libraries, domain entities, and value objects.
  - `shared-domain/`: Domain primitives and business logic shared across services.
- **services/**: Main backend services (e.g., `core/`).
  - `core/`: Example service, organized by DDD layers:
    - `adapters/`: Inbound adapters (HTTP, etc.)
    - `app/`: Application layer (DTOs, service orchestration)
    - `domain/`: Business logic, entities, interfaces, value objects
    - `infrastructure/`: Database, repositories, migrations
- **docker-compose.yml / Dockerfile**: Containerization and orchestration.
- **eslint.config.ts**: Linting configuration.
- **vitest.config.ts**: Test runner configuration.
- **pnpm-workspace.yaml**: Monorepo package management.

---

## Getting Started

### Prerequisites

- [pnpm](https://pnpm.io/) (enable with [Corepack](https://nodejs.org/api/corepack.html): `corepack enable pnpm`)
- [fnm](https://github.com/Schniz/fnm) (recommended Node.js version manager)
- [Docker](https://www.docker.com/)

## Using Dev Containers & Docker Compose Profiles

### Dev Container Support

This project supports [VS Code Dev Containers](https://code.visualstudio.com/docs/devcontainers/containers). You can open the repository in VS Code and select "Reopen in Container" to automatically set up a development environment with all dependencies, tools, and services configured.

**Features:**

- Automatic Node.js, pnpm, and Docker CLI setup
- Pre-configured VS Code extensions
- Automatic startup of required services (database, etc.)

---

### Running Services with Docker Compose Profiles

You can use Docker Compose profiles to selectively start only the services you need for development or testing. For example, to start the database, migrations, and the identity and users services:

```bash
docker compose --profile db --profile migrations --profile identity --profile users up
```

** Simplified Execution **

The services such as `identity` and `users` build upon the `migrations` and `db` profiles. The following command is equivalent to the command above and will launch all the services required to run the `identity` and `users` services.

```bash
docker compose --profile identity --profile users up
```

** Running all profiles **

The following command will launch all profiles.

```bash
docker compose --profile "*" up
```

**Common profiles:**

- `db`: Database services (e.g., PostgreSQL, Redis)
- `migrations`: Database migration jobs
- `identity`: Identity service and related jobs
- `users`: Public users service and related jobs

You can combine profiles as needed. This allows for fast, modular startup and resource usage tailored to your workflow.

**Tip:** If using Dev Containers, most required services will be started automatically, but you can always use the above command to manually start or restart services as needed.

## Cleaning Up Docker Compose Services

To stop and remove all running services, networks, and optionally volumes (data), use the following command:

```bash
docker compose --profile db --profile migrations --profile identity --profile users down --volumes
```

- The `down` command stops and removes containers, networks, and by default leaves volumes/data intact.
- Adding `--volumes` will also remove all named and anonymous volumes, purging all existing data (e.g., database contents).

Use this command if you want a completely fresh environment or need to reset your local data.

---

### Installation

```bash
pnpm install
```

### Running the Project

- **Start all services and database:**
  ```bash
  docker compose --profile db --profile migrations --profile users --profile identity up
  ```
- **Start core service locally (with DB already running):**
  ```bash
  pnpm serve
  ```

---

### Database

- Migrations are in `services/{SERVICE_NAME}/infrastructure/database/migrations/`.
- For local development see `./docker-compose.yml` for an example container that runs migrations for each service
- For integration tests, a testcontainer is used (`db-testcontainer.ts`).

---

## Development

### Linting

```bash
pnpm lint
```

### Testing

```bash
pnpm test
```

- Uses [Vitest](https://vitest.dev/) for unit and integration tests.

### Debugging Services

You can launch a debugger and attach to the running Node.js services using the provided VS Code launch profiles. These profiles are pre-configured in `.vscode/launch.json` to connect to the debugger ports exposed by the containers:

- **Attach: identity-svc-api** (port `9229`)
- **Attach: users-svc-api** (port `9230`)

**How to use:**

1. Start the services with Docker Compose (the containers expose the debug ports by default).
2. In VS Code, open the Run & Debug panel (Ctrl+Shift+D).
3. Select the desired "Attach" profile (e.g., `Attach: identity-svc-api`) and click the green play button.
4. You can now set breakpoints and debug your service code as it runs inside the container.

You can also use the "Serve Identity Service" or "Run Tests" launch profiles to run those commands in a debug terminal.

---

### Code Structure

- Follow DDD principles: keep business logic in `domain/`, infrastructure in `infrastructure/`, and adapters in `adapters/`.
- Shared types and logic go in `lib/shared-domain/`.

---

## Recommended VS Code Extensions

- **ESLint**: Linting and code quality.
- **Vitest**: Test runner integration.

---

## 🔐 GitHub App Setup for Cross-Repository Access

The workflows in this repository use a GitHub App for secure cross-repository access instead of personal access tokens (PATs). This approach is more secure, auditable, and doesn't depend on individual user accounts.

### Why GitHub Apps?

- **Security**: Fine-grained permissions and automatic token expiration
- **Auditability**: Clear tracking of which repositories are accessed
- **Reliability**: No dependence on individual user accounts or manual token rotation
- **Scalability**: Single app can access multiple repositories with proper permissions

### Setting Up the GitHub App

#### 1. Create a GitHub App

1. Go to your organization settings: `https://github.com/organizations/intterra-io/settings/apps`
2. Click **"New GitHub App"**
3. Fill in the required fields:
   - **GitHub App name**: `horizon-platform-deployments` (or similar)
   - **Description**: `Cross-repository deployment automation for Horizon Platform`
   - **Homepage URL**: `https://github.com/intterra-io/horizon-platform`
   - **Webhook**: Uncheck "Active" (not needed for this use case)

#### 2. Configure Permissions

Set the following **Repository permissions**:

- **Contents**: `Read` (to download scripts from target repositories)
- **Metadata**: `Read` (basic repository access)
- **Pull requests**: `Write` (if the trigger scripts create PRs)

#### 3. Repository Access

Choose **"Selected repositories"** and add:

- `intterra-io/horizon-k8s`
- `intterra-io/public-k8s`

#### 4. Install the App

1. After creating the app, click **"Install App"** in the left sidebar
2. Select your organization (`intterra-io`)
3. Choose **"Selected repositories"** and select:
   - `intterra-io/horizon-k8s`
   - `intterra-io/public-k8s`
   - `intterra-io/horizon-platform`
   - `intterra-io/horizon-web-apps`
4. Click **"Install"**

#### 5. Generate and Store Secrets

1. In your GitHub App settings, click **"Generate a private key"**
2. Download the `.pem` file securely
3. Note the **App ID** (visible in the app settings)

#### 6. Configure Repository Variables and Secrets

Add these to your `horizon-platform` repository:

**Variables** (Go to: `https://github.com/intterra-io/horizon-platform/settings/variables/actions`)

| Variable Name                      | Example Value                          | Description                                    |
| ---------------------------------- | -------------------------------------- | ---------------------------------------------- |
| `APP_ID`                           | `2102162`                              | Your GitHub App ID (found in app settings)     |
| `AZURE_CLIENT_ID_COMMERCIAL`       | `ae2f7faf-f175-4199-b6b8-19c5009d5167` | Azure Client ID for commercial cloud           |
| `AZURE_CLIENT_ID_PUBLIC`           | `007a4f9f-98ac-4fda-bfab-9232a1870841` | Azure Client ID for public cloud               |
| `AZURE_TENANT_ID_COMMERCIAL`       | `dd58f16c-b85a-4d66-99e1-f86905453853` | Azure Tenant ID for commercial cloud           |
| `AZURE_TENANT_ID_PUBLIC`           | `dd58f16c-b85a-4d66-99e1-f86905453853` | Azure Tenant ID for public cloud               |
| `AZURE_SUBSCRIPTION_ID_COMMERCIAL` | `aab00dd1-a61d-4ecc-9010-e1b43ef16c9f` | Azure Subscription ID for commercial cloud     |
| `AZURE_SUBSCRIPTION_ID_PUBLIC`     | `b055ea98-fdc4-4ec8-a599-67b1b6f88fe2` | Azure Subscription ID for public cloud         |
| `ACR_COMMERCIAL_SHORT_PATH`        | `identitySvcDev`                       | Commercial Azure Container Registry short name |
| `ACR_COMMERCIAL_FULL_PATH`         | `identitysvcdev.azurecr.io`            | Commercial Azure Container Registry full path  |
| `ACR_PUBLIC_SHORT_PATH`            | `publicfeacrdev01`                     | Public Azure Container Registry short name     |
| `ACR_PUBLIC_FULL_PATH`             | `publicfeacrdev01.azurecr.io`          | Public Azure Container Registry full path      |
| `NODE_ENV_IDENTITY`                | `production`                           | Node environment for the identity service      |
| `NODE_ENV_INCIDENT`                | `production`                           | Node environment for the incident service      |
| `NODE_ENV_PUBLIC_USERS`            | `production`                           | Node environment for public_users service      |

**Secrets** (Go to: `https://github.com/intterra-io/horizon-platform/settings/secrets/actions`)

| Secret Name       | Value                                  | Description                            |
| ----------------- | -------------------------------------- | -------------------------------------- |
| `APP_PRIVATE_KEY` | `-----BEGIN RSA PRIVATE KEY-----\n...` | Contents of the downloaded `.pem` file |

### Security Best Practices

- **Private Key Storage**: Store the private key securely and never commit it to version control
- **Minimal Permissions**: Only grant the minimum required permissions
- **Regular Rotation**: Consider regenerating private keys periodically
- **Access Review**: Regularly review which repositories the app has access to

### Troubleshooting

If you encounter authentication issues:

1. **Verify App Installation**: Ensure the app is installed on the target repositories
2. **Check Permissions**: Verify the app has the required permissions (Contents: Read minimum)
3. **Validate Configuration**: Ensure `APP_ID` (variable) and `APP_PRIVATE_KEY` (secret) are correctly set
4. **Repository Names**: Confirm repository names in workflow files match actual repository names
5. **Azure Configuration**: Verify all Azure-related variables and secrets are properly configured for both commercial and public clouds

## 🔒 Pull Request Approval Workflow

This repository enforces a **two-stage PR approval process** using a custom GitHub Actions workflow.

### How it works

1. **Developer opens a PR**

   - The PR is automatically assigned to a **Partner Tech Lead (PTL)**.
   - PTLs are responsible for the **first layer of review**.

2. **PTL Review**

   - Once a PTL **approves**, the workflow automatically:
     - Requests review from the **Internal Lead (IL)** team.
     - Reassigns the PR to an Internal Lead for ownership.

3. **Internal Lead Review**

   - The Internal Lead provides the **final approval**.
   - Only when **both a PTL and an IL have approved**, the workflow marks the PR as passing the `approval-gate` check.

4. **Merge requirements**
   - Branch protection rules require the `approval-gate` check to be **successful** before merging.
   - This ensures **no PR merges without review and approval from both sides**.

---

### 🛠 Setup Details

#### Teams

- Two GitHub teams are used:
  - Partner Tech Leads (`PARTNER_TEAM_SLUG`)
  - Internal Leads (`INTERNAL_TEAM_SLUG`)

#### Variables

The workflow is parameterized with repository variables so it can be reused across projects.  
Go to: **Settings → Secrets and variables → Variables → Add new variable**  
Set the following:

| Variable Name           | Example Value                 | Purpose                                                       |
| ----------------------- | ----------------------------- | ------------------------------------------------------------- |
| `PARTNER_USERS_CSV`     | `lalittecharch`               | CSV list of members of the Partner Tech Lead team (no @ sign) |
| `INTERNAL_USERS_CSV`    | `jspradlin-intterra,tomeldar` | CSV list of members of the Internal Lead team (no @ sign)     |
| `PARTNER_TEAM_SLUG`     | `capital-numbers-tl-backend`  | Slug of the Partner Tech Lead team                            |
| `INTERNAL_TEAM_SLUG`    | `intterra-tech-leads`         | Slug of the Internal Lead team                                |
| `PTL_ASSIGNEE_FALLBACK` | `lalittecharch`               | Default PTL if no individual reviewer can be inferred         |
| `IL_ASSIGNEE_FALLBACK`  | `jspradlin-intterra`          | Default IL if no individual reviewer can be inferred          |

#### Branch Protection

- Require status check: `approval-gate`
- Optional: reduce “required reviewers” to 0 in GitHub’s native rule (since approvals are enforced by the workflow).

#### CODEOWNERS

Use CODEOWNERS to auto-request Partner Tech Leads on all PRs:

```txt
# .github/CODEOWNERS
# Everything defaults to partner-techleads
*                                   @intterra-io/capital-numbers-tl-backend

# Granular ownership:
services/commercial/press-releases  @intterra-io/intterra-tech-leads
```

---

### ✅ Summary

This workflow guarantees:

- Every PR is first reviewed by a **Partner Tech Lead**.
- Every PR then goes through a **final review by an Internal Lead**.
- Merges are only possible once **both approvals are present**.

This ensures code quality and compliance with our **two-layer review policy** across partner and internal teams.

---

## 🚀 CI/CD Workflows

This repository uses GitHub Actions for automated building, testing, and deployment. The workflows are designed for security, maintainability, and reusability.

### Main Workflows

#### `build-and-deploy-services.yml`

- **Purpose**: Automatically builds and deploys services when changes are detected
- **Triggers**: Push to `dev` or `main` branches, manual dispatch
- **Features**:
  - Intelligent change detection (only builds affected services)
  - Parallel builds for better performance
  - Separate handling for commercial and public cloud environments
  - Automatic deployment to appropriate environments based on branch

#### `deploy-application.yml`

- **Purpose**: Manual deployment of pre-built applications to specific environments
- **Triggers**: Manual dispatch only
- **Features**:
  - Deploy to dev, staging, or production environments
  - Support for both commercial and public cloud deployments
  - Input validation and environment-specific configuration

#### `approval-gate.yml`

- **Purpose**: Enforces two-stage PR approval process
- **Triggers**: PR events (opened, synchronize, review submitted)
- **Features**: Automated reviewer assignment and approval tracking

### Custom Actions

The workflows use reusable custom actions to eliminate code duplication:

#### `.github/actions/build-and-push-service/`

- **Purpose**: Builds and pushes Docker images for services
- **Features**:
  - Handles both main service and migration images
  - Azure Container Registry integration
  - Configurable build arguments and environments
  - Artifact management for downstream jobs

#### `.github/actions/update-k8s-manifests/`

- **Purpose**: Updates Kubernetes manifests in target repositories
- **Features**:
  - Cross-repository access using GitHub App authentication
  - Downloads and executes deployment trigger scripts
  - Supports both commercial and public K8s repositories

### Service Configuration

Services are configured using JSON objects in the workflow files. Each service can specify:

- `name`: Service name for image tagging
- `key`: Directory name under `/services/`
- `dockerfile`: Path to main Dockerfile
- `migrations_dockerfile`: Path to migrations Dockerfile
- `node_env_var`: Environment variable name for NODE_ENV value

### Environment Variables

The workflows use repository variables for configuration and secrets for sensitive data:

- **Variables**: Non-sensitive configuration (Azure IDs, registry paths, NODE_ENV values)
- **Secrets**: Sensitive credentials (private keys, client secrets)

This separation provides better transparency and security while making configuration management easier.

---

## 🐳 Automated Container Image Building

### GitHub Actions Workflow

The project uses GitHub Actions for automated multi-cloud CI/CD with the following features:

- **Multi-cloud deployment**: Separate commercial and public cloud environments
- **Smart service detection**: Only builds services with detected changes
- **Intelligent tagging strategy**:
  - `latest` for main branch deployments
  - `{branch-name}` for feature branches (e.g., `dev`, `feature-xyz`)
  - `pr-{number}` for pull requests (e.g., `pr-9`)
  - `v{version}`, `{major}.{minor}`, `{major}` for semantic version tags
  - `sha-{commit}` for commit traceability (e.g., `sha-bedea50`)
- **Build optimization**: Docker layer caching via GitHub Actions cache
- **Security**: Azure federated identity (no stored credentials)
- **Dual image builds**: Main service and migration containers per service

### Workflow Triggers

```yaml
on:
  push:
    branches: [dev, main]
    tags: ['v*']
    paths: ['.github/workflows/build-and-deploy-services.yml', 'services/**', 'lib/**']
  pull_request:
    branches: [dev, main]
    paths: ['.github/workflows/build-and-deploy-services.yml', 'services/**', 'lib/**']
  workflow_dispatch:
    # Manual execution with cloud and service selection
```

### Multi-Cloud Architecture

The workflow supports two distinct cloud environments:

#### Commercial Cloud

- **Registry**: `{ACR_COMMERCIAL_FULL_PATH}` (configured via variables)
- **Services**:
  - `identity-service` - User authentication and authorization
  - `incident-service` - Incident management and tracking
- **Deployment targets**: `horizon-k8s` repository
- **Images built**:
  - `{registry}/identity-service:{tag}`
  - `{registry}/identity-service-migrations:{tag}`
  - `{registry}/incident-service:{tag}`
  - `{registry}/incident-service-migrations:{tag}`

#### Public Cloud

- **Registry**: `{ACR_PUBLIC_FULL_PATH}` (configured via variables)
- **Services**:
  - `public-users-service` - Public user management
- **Deployment targets**: `public-k8s` repository
- **Images built**:
  - `{registry}/public-users-service:{tag}`
  - `{registry}/public-users-service-migrations:{tag}`

### Automated Deployment Strategy

| Branch | Environment | Commercial Cloud    | Public Cloud        |
| ------ | ----------- | ------------------- | ------------------- |
| `dev`  | Development | Auto-deploy to dev  | Auto-deploy to dev  |
| `main` | QA/Staging  | Auto-deploy to qa   | Auto-deploy to qa   |
| `main` | Production  | Manual trigger only | Manual trigger only |

### Change Detection Logic

The workflow intelligently determines which services to build:

1. **Global changes** (rebuild all services):

   - Workflow file modifications
   - Library changes (`lib/**`)
   - Root configuration files (`package.json`, `tsconfig.json`, etc.)

2. **Service-specific changes** (rebuild only affected services):

   - Changes in `services/{service-name}/`

3. **Manual override** (workflow_dispatch):
   - Select specific cloud environment
   - Choose individual services to build
   - Force build all services regardless of changes

### Creating Releases with Semantic Versioning

To trigger production builds with semantic version tags:

```bash
# 1. Prepare your release (ensure you're on main branch)
git checkout main
git pull origin main

# 2. Create and push a semantic version tag
git tag -a v1.2.0 -m "Release v1.2.0 - Enhanced incident management"
git push origin v1.2.0

# 3. GitHub Actions automatically creates these container images:
#    Commercial Cloud:
#    - {registry}/identity-service:v1.2.0
#    - {registry}/identity-service:1.2
#    - {registry}/identity-service:1
#    - {registry}/incident-service:v1.2.0
#    - {registry}/incident-service:1.2
#    - {registry}/incident-service:1
#
#    Public Cloud:
#    - {registry}/public-users-service:v1.2.0
#    - {registry}/public-users-service:1.2
#    - {registry}/public-users-service:1
```

**Alternative: Create releases via GitHub UI**

1. Go to repository → **Releases** → **Create a new release**
2. Enter tag version: `v1.2.0`
3. Fill in release title and description
4. Click **Publish release**

**Semantic Versioning Guidelines:**

- **Major** (`v2.0.0`): Breaking changes, incompatible API changes
- **Minor** (`v1.1.0`): New features, backward compatible functionality
- **Patch** (`v1.0.1`): Bug fixes, backward compatible patches
- **Pre-release** (`v1.0.0-beta.1`, `v1.0.0-rc.1`): Testing versions

### Manual Deployment Options

#### Build Specific Services

```bash
# Trigger via GitHub UI - Actions → Build and Deploy Services → Run workflow
# Select:
# - Cloud: commercial, public, or both
# - Services: identity-svc,incident-svc (or leave blank for all)
# - Environment: dev, qa, production, or none
```

#### Deploy Pre-Built Images

Use the `deploy-application.yml` workflow for deploying existing images:

```bash
# GitHub UI - Actions → Trigger Application Deployment Pull Request → Run workflow
# - Cloud: commercial or public
# - Application: identity-service, incident-service, or public-users
# - Environment: dev, qa, or production
# - Tag: specific image tag to deploy
```

### Local Development

```bash
# Build a service locally (example: identity service)
docker build -f services/identity-svc/Dockerfile.identity -t identity-service:local .

# Build migrations image
docker build -f services/identity-svc/Dockerfile.identity-migrations -t identity-service-migrations:local services/identity-svc/

# Run with Docker Compose
docker compose --profile identity up -d
```

### Monitoring Builds

- **GitHub Actions**: Monitor workflow runs in the Actions tab
- **Artifacts**: Build outputs are saved as artifacts for debugging
- **Logs**: Comprehensive logging shows which services were built and why
- **Deployment tracking**: Cross-repository deployment status via GitHub Apps
