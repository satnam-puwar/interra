# AGENTS.md

This file provides **instructions for AI coding agents** (Copilot, Cursor, etc.) working in this repo.

If anything here conflicts with the codebase, **the codebase wins**. When in doubt, use `services/attachment-svc` as the reference implementation for structure, flow, and patterns.

## Non‑Negotiables (Do Not Deviate)

- **Runtime**: Node.js 24+
- **Language**: TypeScript (strict)
- **Package manager**: `pnpm` (via Corepack). **Never** use npm/yarn.
- **HTTP framework**: Fastify. **Never** use Express.
- **Validation / typing**: TypeBox + `@fastify/type-provider-typebox`
- **Database**: PostgreSQL via **Kysely**. **Never** use Prisma/TypeORM/Sequelize.
- **Testing**: **Vitest**. **Never** use Jest.
- **AuthZ**: Casbin via `lib/authz`

## Repo Orientation

- `lib/`: shared packages (errors, http, mediator, authz, shared-domain, etc.)
- `services/`: microservices (each service is self-contained with `bootstrap.ts` + `main.ts`)
- `docs/`: high-level documentation
- `specs/`: requirements + API specs

### Canonical Service Layout (Follow This)

Within a service (see `services/attachment-svc`):

- `main.ts`: entrypoint
- `bootstrap.ts`: DI/composition root; wires infrastructure + builds mediator
- `adapters/`: Fastify server + external integrations
- `domain/`: entities, domain logic, repository *interfaces*
- `features/`: use cases + routes + schemas, grouped by feature
- `infrastructure/`: Kysely DB, repository *implementations*, migrations, external clients

## Development Commands

Use root scripts unless a service defines something more specific.

- Install: `corepack enable && pnpm install`
- Lint + typecheck: `pnpm lint`
- Typecheck only: `pnpm type-check`
- Tests: `pnpm test` (or `pnpm test:watch`, `pnpm test:coverage`)
- Run a service (watch): `pnpm serve:<service>` (example: `pnpm serve:attachment-svc`)
- Run a service (no watch): `pnpm start:<service>`
- Build a service: `pnpm build:<service>`

## Docker Compose (Local Infrastructure)

`docker-compose.yml` uses **profiles**. Typical flows:

- Run DB + migrations only: `docker compose --profile db --profile migrations up`
- Run a service stack: `docker compose --profile attachment up` (or `identity`, `users`, `event-log`, `incident`, etc.)

Notes:

- The Dev Container sets up tools and runs `pnpm install`, but does **not** auto-start compose services by default.

## Architecture Rules (Layer Boundaries)

These boundaries are enforced by lint rules; do not fight them.

### Domain layer (`domain/`)

- Contains pure business logic.
- Must not import Fastify, Kysely, or other infrastructure.
- Defines repository **interfaces** (not implementations).

### Features layer (`features/`)

- **Use cases** (`*.use-case.ts`): orchestrate domain; depend on domain interfaces.
- **Routes** (`*.route.ts`): adapt HTTP → mediator call; do **not** call repositories directly.
- **Schemas** (`*.schema.ts`): request/response schemas; no infrastructure.
- **Aggregators** (`features/<feature>/use-cases.ts`, `features/use-cases.ts`, `features/<feature>/routes.ts`): only compose; keep imports clean.

### Adapters layer (`adapters/`)

- Fastify server configuration and registrations.
- Receives dependencies from `bootstrap.ts` (composition root).

### Infrastructure layer (`infrastructure/`)

- Implements domain interfaces (repositories, external clients).
- Uses Kysely, PostgresDialect, etc.

## Fastify + TypeBox Route Expectations

Follow the existing pattern:

- Route plugins should use `FastifyPluginCallbackTypebox`.
- Route definitions should be generically typed with `Static<typeof schema>` for `Body/Params/Headers/Reply`.
- Routes should execute business logic via the mediator:
  - `await mediator.execute('<use-case-key>', ctx, request)`

## Mediator / Use Case Pattern (Attachment‑svc is the Template)

When adding a new endpoint:

1) Create a new use-case folder:

- `services/<service>/features/<feature>/<use-case>/`
- Files:
  - `<use-case>.use-case.ts`
  - `<use-case>.schema.ts`
  - `<use-case>.route.ts`

2) Add the use case to the feature’s `use-cases.ts` aggregator.

3) Ensure the feature’s `routes.ts` registers the route plugin.

4) Ensure the service-level `features/use-cases.ts` and `features/routes.ts` include the feature.

5) Wire dependencies in `bootstrap.ts` (composition root). Do not instantiate dependencies inside routes/use cases.

## Repository Pattern (Persistence)

- Repository interfaces belong in `domain/`.
- Implementations belong in `infrastructure/`.
- Prefer a **single `save(entity)`** method over multiple CRUD methods when the service uses that pattern.
- Do not put business rules in repositories; put business rules in domain entities.

## Errors

Use the shared error classes from `lib/errors` (e.g., `BadValueError`, `NotFoundError`, `ForbiddenError`, `UnauthorizedError`, `ValidationError`).

## Tests

- Co-locate tests: `*.spec.ts` next to the source file.
- Use Vitest APIs (`describe`, `it`, `expect`).
- For integration tests, prefer `@testcontainers/postgresql` and existing service patterns.

### Run a specific service’s tests

Use workspace filtering so you only run the service you’re touching:

- `pnpm --filter @intterra/attachment-svc test`
- `pnpm --filter @intterra/attachment-svc test:watch`
- `pnpm --filter @intterra/attachment-svc test:coverage`

### Run a specific test file (recommended)

Don’t rely on `**` globs unless you’ve enabled bash globstar.

- Service-scoped (preferred):
  - `pnpm --filter @intterra/attachment-svc test features/attachments/create-attachment/create-attachment.use-case.spec.ts`

- Repo-scoped (works, but runs with the root vitest project):
  - `pnpm test services/attachment-svc/features/attachments/create-attachment/create-attachment.use-case.spec.ts`

### Run a specific test name (substring match)

- File + test name:
  - `pnpm --filter @intterra/attachment-svc test features/attachments/create-attachment/create-attachment.use-case.spec.ts -t "should reuse existing attachment"`

Notes:

- `pnpm --filter` targets the package name from `services/<service>/package.json`.
- Passing a path like `features/.../*.spec.ts` is relative to the service workspace when used with `--filter`.

## Documentation to Read Before Larger Changes

- `docs/authorization.md` (authz model and expectations)
- `services/event-log-svc/README.md` (service workflows)
- `specs/attachment-service/` and `specs/event-log/` (requirements + API specs)

## Common Pitfalls (Avoid)

- Don’t introduce npm/yarn, Jest, Express, or Prisma/TypeORM.
- Don’t query the database from routes.
- Don’t import infrastructure into use cases.
- Don’t add new global config patterns; follow service `config.ts` conventions.
- Don’t use default exports.
- Don’t create `__tests__` folders; co-locate `*.spec.ts`.
