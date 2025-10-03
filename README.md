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

| Variable Name            | Example Value                 | Purpose |
|---------------------------|------------------------------|---------|
| `PARTNER_USERS_CSV`      | `lalittecharch`               | CSV list of members of the Partener Tech Lead team (no @ sign) |
| `INTERNAL_USERS_CSV`     | `jspradlin-intterra,tomeldar`         | CSV list of members of the Internal Lead team no (@ sign) |
| `PARTNER_TEAM_SLUG`      | `capital-numbers-tl-backend`  | Slug of the Partner Tech Lead team |
| `INTERNAL_TEAM_SLUG`     | `intterra-tech-leads`         | Slug of the Internal Lead team |
| `PTL_ASSIGNEE_FALLBACK`  | `lalittecharch`               | Default PTL if no individual reviewer can be inferred |
| `IL_ASSIGNEE_FALLBACK`   | `jspradlin-intterra`          | Default IL if no individual reviewer can be inferred |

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
