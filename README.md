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

### Installation
```bash
pnpm install
```

### Running the Project
- **Start all services and database:**
  ```bash
  docker-compose up
  ```
- **Start core service locally (with DB running):**
  ```bash
  pnpm serve
  ```

### Database
- Migrations are in `services/core/infrastructure/database/migrations/`.
- Local development uses PostgreSQL (see `docker-compose.yml`).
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

### Code Structure
- Follow DDD principles: keep business logic in `domain/`, infrastructure in `infrastructure/`, and adapters in `adapters/`.
- Shared types and logic go in `lib/shared-domain/`.

---

## Recommended VS Code Extensions
- **ESLint**: Linting and code quality.
- **Vitest**: Test runner integration.
