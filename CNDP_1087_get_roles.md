# CNDP-1087: Get Roles Within Tenant

## Goal

Expose an endpoint in `services/identity-svc` that returns all active roles available to the authenticated user's tenant (scoped via enabled tenant modules). This is a read-only operation.

## Summary

Add a `/roles` GET route that returns an array of `RoleDTO` objects. Data are sourced from `identity.roles` joined to `identity.tenant_modules`, filtered to the caller's tenant and active records.

## Assumptions

1. Only roles whose module is enabled (tenant_modules.isActive = true) for the tenant are returned.
2. Only active roles are returned (roles.isActive = true).
3. No pagination or filtering (e.g., by moduleId or name) required for this story.
4. Empty result returns `200` with `[]` (no special error).
5. Authorization middleware already injects authenticated user context (tenantId, userId).
6. Roles are immutable for this story (no create/update/delete endpoints in scope).

## Non-Goals (Out of Scope Now)

- Pagination.
- Filtering by moduleId or role name.
- Including inactive roles via a flag.
- Caching layer.
- Role creation / management endpoints.

## Data Contract

### RoleDTO

```jsonc
{
  "id": "<uuid>",
  "createdAt": "<iso8601>",
  "updatedAt": "<iso8601>",
  "createdBy": "<uuid>",
  "updatedBy": "<uuid>",
  "attributes": {
    "name": "User Admin",
    "description": "Administrator role for user operations",
    "moduleId": "<uuid>",
    "isActive": true
  }
}
```

### GET /roles

| Aspect        | Details                                                                       |
| ------------- | ----------------------------------------------------------------------------- |
| Method        | GET                                                                           |
| Path          | `/roles`                                                                      |
| Auth Required | Yes (global auth middleware)                                                  |
| Query Params  | None (initial scope)                                                          |
| Responses     | `200 OK` (array of RoleDTO), typical error responses via global error handler |
| Error Cases   | Standard 401/403 from middleware; 500 on infra failure                        |

Example Success Response (`200`):

```json
[
  {
    "id": "2f9c1c6e-5b8b-4d52-8c20-9cf9e4f9c001",
    "createdAt": "2025-08-18T12:00:00.000Z",
    "updatedAt": "2025-08-18T12:00:00.000Z",
    "createdBy": "9ad4fd8e-1f1c-42d2-930b-1d1c4d1c1111",
    "updatedBy": "9ad4fd8e-1f1c-42d2-930b-1d1c4d1c1111",
    "attributes": {
      "name": "User Admin",
      "description": "Administrator role",
      "moduleId": "ab12cd34-5678-90ef-ab12-34567890abcd",
      "isActive": true
    }
  }
]
```

Empty Response:

```json
[]
```

## Architecture Changes

### Domain

- Extend `IRoleRepository` with `getRolesByTenant(tenantId: UUID): Promise<Role[]>`.
- Add new `IRoleService` interface with `getRolesByTenantId(tenantId: string): Promise<Role[]>`.

### Infrastructure

- Implement `getRolesByTenant` in `PgRoleRepo` (reuse join from `getRolesByNames` minus name filter).

### Application / Services

- Add `RoleService` with a simple pass-through to repository (future logic extension point).

### DTO Layer

- Add `app/dtos/role.ts` containing `RoleDTO` + `transformRoleToDTO`.
- Export via `app/dtos/index.ts`.

### HTTP Adapter

- Add `routes/roles.ts`:
  - GET `/` → returns `RoleDTO[]`.
  - Schema built with `createEntitySchema` equivalent (attributes: name, description, moduleId, isActive).
  - Uses `getAuthenticatedUser(request)` to derive tenantId.

### DI Container

- Instantiate `RoleService` and expose as `roleService` on `diContainer`.

### Tests

1. Service tests (`role.service.spec.ts`):
   - Returns roles.
   - Returns empty array when none.
   - Filters out inactive roles (mock repository scenario if needed, or covered by repo test if added later).
2. Route tests (`routes/roles.spec.ts`):
   - 200 with array.
   - 200 with empty array.
   - Auth enforcement indirectly (can reuse authenticated test harness like other route specs).

## Error Handling

Leverages existing global error handler plugin. No role-specific errors expected for empty states.

## Acceptance Criteria

1. Calling `GET /roles` with valid auth for a tenant returns only that tenant's active roles linked to active tenant modules.
2. Returns `[]` when tenant has no roles available.
3. Endpoint documented in this spec and reflected in generated Swagger.
4. Tests cover success + empty list.
5. No regression in existing tests (all pass).

## Implementation Checklist

- [ ] Update `domain/interfaces/role-repo.ts` (add method signature).
- [ ] Implement `getRolesByTenant` in `PgRoleRepo`.
- [ ] Add `domain/interfaces/role-service.ts`.
- [ ] Implement `app/services/role.ts` + export in `services/index.ts` & interfaces barrel.
- [ ] Add `app/dtos/role.ts` + export in `dtos/index.ts`.
- [ ] Create `adapters/http/routes/roles.ts` + register in `adapters/http/server.ts`.
- [ ] Update `di.ts` to wire `roleService`.
- [ ] Add service tests.
- [ ] Add route tests.
- [ ] Run lint & tests; ensure green.
- [ ] Update this spec status if scope changes.

## Future Enhancements (Documented for backlog)

- Pagination & filtering (`?moduleId=...`, `?search=`).
- Include inactive roles via `?includeInactive=true`.
- Caching of static role catalog per tenant.
- Auditing of role list access if compliance requires.

## Rollout / Risk

Low risk: additive endpoint + interface extension. Ensure repository change doesn't break existing compile (TypeScript will surface missing implementations if forgotten elsewhere).

## Open Questions (If any arise later)

- Should module metadata be embedded with each role? (Currently not requested.)
- Should we preemptively shape contract for pagination? (Skipping until needed.)

---

Status: Draft (ready for implementation)
