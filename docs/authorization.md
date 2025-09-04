# Authorization Guide

This document explains how to implement and enforce authorization in the Horizon Platform using Casbin, with both coarse-grained (endpoint-level) and fine-grained (service-level) checks. It covers:

- Decorating Fastify endpoints for coarse-grained authorization
- Enforcing fine-grained authorization in core application services

---

## 1. Coarse-Grained Authorization (Endpoint Level)

Coarse-grained authorization is enforced at the HTTP layer, typically in Fastify route handlers, to quickly check if a principal (user) with a given role can perform an action on a resource type within a tenant.

### Fastify Plugin: `fastify-authz`

The [`fastify-authz.ts`](../lib/http/middleware/authz/fastify-authz.ts) plugin integrates authorization checks into Fastify routes. It uses the Casbin enforcer and your coarse-grained policies (see `p2` policies in [`policy.csv`](../lib/authz/policy/policy.csv)).

#### **How to Use**

1. **Register the Plugin:**

Register the `fastify-authz` plugin in your Fastify app, providing the required options:

```typescript
import { fastifyAuthz } from 'path-to-fastify-authz';

fastify.register(fastifyAuthz, {
  authorizationService, // your instance of the authorization service
  getPrincipal: req => req.principal, // function to extract the principal from the request
  hook: 'preHandler', // Fastify lifecycle hook to use
  authorizationCheckLevel: 'coarse', // 'coarse' or 'fine'
});
```

This ensures that authorization checks are enforced on your routes according to your configuration.

2. **Decorate Endpoints:**

Add an `auth` config to your route definition:

```typescript
fastify.post(
  '/',
  {
    config: {
      auth: {
        requires: [
          {
            action: 'group:create',
            resource: req => describeResource(req, 'group', 'identity'),
          },
        ],
        // mode: 'all' | 'any' (default: 'any')
        // allowAnonymous: false (default)
      },
    },
    // ...other route options
  },
  async (request, reply) => {
    // ...handler code
  },
);
```

- The plugin will automatically enforce the coarse-grained policy before your handler runs.
- If the principal is not authorized, a `403 Forbidden` error is thrown.

#### **How It Works**

- The plugin extracts the principal (user) from the request.
- It checks the required action and resource kind against the user's roles and the `p2` policies.
- If any required check fails, the request is rejected.

---

## 2. Fine-Grained Authorization (Service Level)

Fine-grained authorization is enforced in your core application services, allowing you to check permissions on specific resource instances or with additional context.

### Example: `GroupService`

In [`GroupService`](../services/identity-svc/app/services/group.ts), fine-grained checks are performed using the `enforceOrThrow` method of your authorization service.

#### **How to Enforce Fine-Grained Checks**

```typescript
await this.authz.enforceOrThrow(principal, 'group:create', {
  kind: 'group',
  name: payload.name,
  tenant: payload.tenantId.attributes.value,
  uri: `tenant/${payload.tenantId.attributes.value}/group`,
});
```

- `principal`: The user or entity performing the action.
- `'group:create'`: The action being performed.
- The third argument is a resource object, which can include detailed attributes (e.g., `uri`, `kind`, `tenant`). The fields `uri`, `kind`, `tenant` are currently required. You can see the `model.conf` for more information.
- The method will throw an error if the principal is not authorized according to your fine-grained (`p`) policies.

#### **When to Use Fine-Grained Checks**

- When you need to enforce permissions on specific resource instances (e.g., a particular group or user).
- When additional business logic or context is required for the authorization decision.

---

## 3. Policy and Model Overview

- **Coarse-grained policies** (`p2`): Role-based, resource kind, tenant, action. Used at the endpoint layer.
- **Fine-grained policies** (`p`): User/resource-instance-based, with URIs and detailed attributes. Used in service/business logic.
- **Grouping policies** (`g`): Assign users to roles within a tenant.

See [`model.conf`](../lib/authz/config/model.conf) and [`policy.csv`](../lib/authz/config/policy.csv) for details and examples.

---

## 4. Best Practices

- Use coarse-grained checks at the HTTP layer to block unauthorized requests early.
- Use fine-grained checks in services for sensitive operations or resource-instance-level permissions.
- Keep your policy files organized and well-commented.
- Use resource URIs for consistent and scalable fine-grained access control.

---

For more details, see the code examples in the referenced files and the comments in your model and policy files.
