# Horizon Platform

A modular, domain-driven monorepo for building scalable backend services with TypeScript, Fastify, and PostgreSQL. The project is organized for clear separation of concerns, testability, and maintainability.

---

## Monorepo Structure

- **lib/**: Shared libraries used across services (errors, http, mediator, authz, shared-domain, etc.).
- **services/**: Backend services (e.g., `attachment-svc`, `identity-svc`, `incident-svc`, `event-log-svc`).
  - Each service typically contains:
    - `main.ts`: Entry point
    - `bootstrap.ts`: Dependency injection / composition root
    - `adapters/`: Inbound adapters (Fastify HTTP server, external integrations)
    - `domain/`: Business logic, entities, repository interfaces
    - `features/`: Use cases + routes + schemas organized by feature (DDD)
    - `infrastructure/`: Database (Kysely), migrations, repository implementations
- **docs/**: High-level documentation (e.g., authorization patterns)
- **specs/**: Requirements and API specs for key services
- **docker-compose.yml**: Local development orchestration (profiles per service)
- **pnpm-workspace.yaml**: Workspace configuration
- **eslint.config.ts** / **vitest.config.ts**: Linting + test runner configuration

---

## Getting Started

### Prerequisites

- Node.js 24+ (this repo enforces `>=24.0.0`)
- [pnpm](https://pnpm.io/) via [Corepack](https://nodejs.org/api/corepack.html)
- [Docker](https://www.docker.com/) + Docker Compose

Quick setup:

```bash
corepack enable
pnpm install
```

## Using Dev Containers & Docker Compose Profiles

### Dev Container Support

This project supports [VS Code Dev Containers](https://code.visualstudio.com/docs/devcontainers/containers). You can open the repository in VS Code and select "Reopen in Container" to automatically set up a development environment with all dependencies, tools, and services configured.

**Features:**

- Automatic Node.js, pnpm, and Docker CLI setup
- Pre-configured VS Code extensions
- Runs `pnpm install` on first create (services are not auto-started by default)

---

### Running Services with Docker Compose Profiles

You can use Docker Compose profiles to selectively start only the services you need for development or testing. For example, to start the database, migrations, and the identity + public users services:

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
- `users`: Public users service (`public-users`) and related jobs
- `attachment`: Attachment service and related jobs
- `event-log`: Event log service and related jobs
- `incident`: Incident service and related jobs
- `cad`, `etl`, `notification`, `proximity-alerts`: Additional services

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

Two common workflows:

- **Run a service in Docker Compose (includes DB + migrations):**
  ```bash
  docker compose --profile identity up
  ```

- **Run a service with `pnpm` (with DB/migrations already running):**
  ```bash
  docker compose --profile db --profile migrations up
  pnpm serve:attachment-svc
  ```

---

### Database

- Migrations are in `services/{SERVICE_NAME}/infrastructure/database/migrations/`.
- For local development see `./docker-compose.yml` for an example container that runs migrations for each service
- For integration tests, a testcontainer is used (`db-testcontainer.ts`).

### File Validation Configuration

Some endpoints (notably in `attachment-svc`) validate file uploads by both MIME type and file extension. Allowed types and extensions are configurable via environment variables:

- `ALLOWED_FILE_TYPES`: Comma-separated list of allowed MIME types (e.g. `application/pdf,image/jpeg,image/png`)
- `ALLOWED_FILE_EXTENSIONS`: Comma-separated list of allowed file extensions (e.g. `pdf,jpg,png`)

If either the file's MIME type or extension is not allowed, the upload is rejected.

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

You can attach a debugger to running Node.js services using the provided VS Code launch profiles in `.vscode/launch.json`.

- **Attach: identity-svc-api** (port `9229`)
- **Attach: public-users-svc-api** (port `9230`)
- **Attach: attachment-svc-api** (port `9227`)
- **Attach: event-log-svc-api** (port `9231`)

**How to use:**

1. Start the services with Docker Compose (the containers expose the debug ports by default).
2. In VS Code, open the Run & Debug panel (Ctrl+Shift+D).
3. Select the desired "Attach" profile (e.g., `Attach: identity-svc-api`) and click the green play button.
4. You can now set breakpoints and debug your service code as it runs inside the container.

You can also use the "Serve Identity Service" or "Run Tests" launch profiles to run those commands in a debug terminal.

---

### Code Structure

- Follow DDD principles: keep business logic in `domain/`, infrastructure in `infrastructure/`, and adapters in `adapters/`.
- Use cases + HTTP routes live under `features/` (see `attachment-svc` for the canonical pattern).
- Shared types and logic go in `lib/` (notably `lib/shared-domain/`, `lib/http/`, `lib/mediator/`).

---

## Service Conventions (attachment-svc as the reference)

If you’re adding a new endpoint or feature, `attachment-svc` is the best reference for structure and flow:

- **HTTP layer**: Fastify route plugins live alongside their use case under `services/attachment-svc/features/<feature>/<use-case>/*.route.ts`.
- **Use cases**: Business orchestration lives in `*.use-case.ts` and is executed via the mediator (string keys like `attachment.create`).
- **Feature aggregation**: `features/<feature>/use-cases.ts` aggregates a feature’s use cases; `features/use-cases.ts` aggregates the whole service.
- **Composition root**: `services/attachment-svc/bootstrap.ts` wires repositories, authz, storage, and builds the mediator.
- **Infrastructure**: Postgres access is via Kysely in `services/attachment-svc/infrastructure/`.

---

## Recommended Reading

Start here for context and conventions:

- `docs/authorization.md` (authorization model + expectations)
- `services/event-log-svc/README.md` (service overview + local workflows)
- `services/proximity-alerts/README.md` (example of a more specialized service)
- `services/etl-svc/README.md` (ETL conventions and workflows)
- `lib/mediator/` and `lib/http/` (cross-cutting patterns used by most services)
- `specs/attachment-service/` and `specs/event-log/` (requirements + API specs)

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

#### 4. Install the App

1. After creating the app, click **"Install App"** in the left sidebar
2. Select your organization (`intterra-io`)
3. Choose **"Selected repositories"** and select:
   - `intterra-io/horizon-k8s`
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

#### Core Variables

| Variable Name           | Example Value                          | Description                                               |
| ----------------------- | -------------------------------------- | --------------------------------------------------------- |
| `APP_ID`                | `2102162`                              | Your GitHub App ID (found in app settings)                |
| `AZURE_CLIENT_ID`       | `9313ce02-f774-4198-b4e6-9d185de039e0` | Azure Client ID for accessing Azure Resources (ACR)       |
| `AZURE_TENANT_ID`       | `ed7990c3-61c2-477d-85e9-1a396c19ae94` | Azure Tenant ID for accessing Azure Resources (ACR)       |
| `AZURE_SUBSCRIPTION_ID` | `641d3872-8322-4bdb-83ce-bfbc119fa3cd` | Azure Subscription ID for accessing Azure Resources (ACR) |
| `AZURE_CLOUD_TYPE`      | `AzureUSGovernment`                    | Azure cloud type for accessing Azure Resources (ACR)      |
| `ACR_SHORT_PATH`        | `intterra`                             | ACR short name                                            |
| `ACR_FULL_PATH`         | `intterra.azurecr.us`                  | ACR full path container registry                          |
| `NODE_ENV_CAD`          | `production`                           | Node environment for the cad service                      |
| `NODE_ENV_IDENTITY`     | `production`                           | Node environment for the identity service                 |
| `NODE_ENV_INCIDENT`     | `production`                           | Node environment for the incident service                 |
| `NODE_ENV_PUBLIC_USERS` | `production`                           | Node environment for public_users service                 |
| `NODE_ENV_ATTACHMENT`   | `production`                           | Node environment for attachment service                   |
| `NODE_ENV_EVENT_LOG`    | `production`                           | Node environment for event log service                    |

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
5. **Azure Configuration**: Verify all Azure-related variables and secrets are properly configured

## 🔒 Pull Request Phase Gate Workflow

This repository enforces a **two-phase PR review process** using the `pr-phase-gate.yml` GitHub Actions workflow. The workflow intelligently manages reviewer assignments, phase transitions, and approval gates.

### How it works

1. **Developer opens a PR**

   - The PR automatically enters the **Partner phase**.
   - The **Partner Tech Lead (PTL)** team is requested for review.
   - Individual PTL members are assigned based on availability.
   - PR is labeled with `phase: partner` and `gate: pending`.

2. **Partner Phase Review**

   - PTLs conduct the **first layer of review**.
   - Once a PTL **approves**, the workflow automatically:
     - Transitions the PR to the **Internal phase** (`phase: internal` label).
     - Requests review from the **Internal Lead (IL)** team.
     - Removes the PTL team review request.
     - Reassigns the PR to Internal Lead members.

3. **Internal Phase Review**

   - The Internal Lead provides the **final approval**.
   - When an IL **approves**, the workflow:
     - Marks the PR as `gate: passed`.
     - Clears all assignees (review complete).
     - Sets the `approval-gate` status check to **success**.

4. **Phase Transitions & Rollback**

   - **IL requests changes**: PR transitions back to `phase: partner`, PTL approvals are dismissed, and PTL members are reassigned.
   - **PTL requests changes**: PR remains in `phase: partner` with frozen assignments until updates are made.
   - **Code updates (synchronize)**: Assignments and reviewer requests are frozen to avoid churn during active development.

5. **Merge requirements**
   - Branch protection rules require the `approval-gate` status check to be **successful** before merging.
   - This ensures **no PR merges without approval from both Partner and Internal teams**.

---

### 🛠 Setup Details

#### Teams

Two GitHub teams are used:

- **Partner Tech Leads** (`capital-numbers-tl-backend`)
- **Internal Leads** (`intterra-tech-leads`)

#### Secrets

The workflow requires organization-level access to read team memberships:

| Secret Name      | Purpose                                  |
| ---------------- | ---------------------------------------- |
| `ORG_READ_TOKEN` | GitHub token with `read:org` permissions |

**Note**: This token is used to fetch team member lists for intelligent assignee selection.

#### Environment Variables

The workflow is configured via environment variables in the workflow file:

| Variable        | Value                        | Purpose                     |
| --------------- | ---------------------------- | --------------------------- |
| `ORG`           | `intterra-io`                | GitHub organization name    |
| `PARTNER_TEAM`  | `capital-numbers-tl-backend` | Partner Tech Lead team slug |
| `INTERNAL_TEAM` | `intterra-tech-leads`        | Internal Lead team slug     |

#### Branch Protection

Configure branch protection for the `dev` branch:

- Require status check: `approval-gate`
- Optional: Set required approvals to 0 (approvals are enforced by the workflow logic).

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

### 🏷️ Phase Labels

The workflow uses labels to track PR state:

- **Phase labels** (mutually exclusive):

  - `phase: partner` - PR is in Partner review phase
  - `phase: internal` - PR has moved to Internal review phase

- **Gate labels**:
  - `gate: pending` - Awaiting required approvals
  - `gate: passed` - All required approvals received

### 🔄 Workflow Behavior

#### Intelligent Assignment

- **Partner phase**: Assigns available PTL members (excludes PR author, bots, and current assignees).
- **Internal phase**: Assigns available IL members when transitioning from Partner phase.
- **Freeze on synchronize**: Does not change assignments when code is updated.
- **Freeze on changes requested**: Maintains current assignments until issues are resolved.

#### Short-Circuit Logic

- **Any Internal approval** immediately passes the gate, regardless of Partner approval state.
- This allows Internal Leads to expedite critical fixes or urgent changes.

#### Dismissal & Rollback

- When an Internal Lead requests changes, all Partner approvals are automatically dismissed.
- This ensures Partners re-review the updated code before Internal re-approval.

---

### ✅ Summary

This workflow guarantees:

- Every PR is reviewed by **Partner Tech Leads** first (unless short-circuited by Internal approval).
- Every PR requires **Internal Lead approval** to pass the gate.
- Merges are only possible once the `approval-gate` status check passes.
- Intelligent phase management prevents reviewer churn and ensures efficient collaboration.

This ensures code quality and compliance with our **two-phase review policy** across partner and internal teams.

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
  - Automatic deployment to appropriate environments based on branch

#### `deploy-application.yml`

- **Purpose**: Manual deployment of pre-built applications to specific environments
- **Triggers**: Manual dispatch only
- **Features**:
  - Deploy to dev, staging, or production environments
  - Input validation and environment-specific configuration

#### `pr-phase-gate.yml`

- **Purpose**: Enforces two-phase PR review process with intelligent phase management
- **Triggers**: PR events (opened, reopened, synchronize, ready_for_review, review submitted, edited, dismissed)
- **Features**: Automated phase transitions, reviewer assignment, approval tracking, and rollback handling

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
#    - {registry}/identity-service:v1.2.0
#    - {registry}/identity-service:1.2
#    - {registry}/identity-service:1
#    - {registry}/incident-service:v1.2.0
#    - {registry}/incident-service:1.2
#    - {registry}/incident-service:1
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
# - Services: identity-svc,incident-svc (or leave blank for all)
# - Environment: dev, qa, production, or none
```

#### Deploy Pre-Built Images

Use the `deploy-application.yml` workflow for deploying existing images:

```bash
# GitHub UI - Actions → Trigger Application Deployment Pull Request → Run workflow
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
