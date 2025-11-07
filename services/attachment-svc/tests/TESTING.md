# Testing with Mocked Use Cases

This guide shows how to test Fastify routes that use the mediator pattern with fully mocked use cases.

## Overview

The `buildMockedRuntimeUseCases()` function creates mocked versions of all use cases with their `handle` methods replaced by `vi.fn()` mocks. This allows you to:

1. Control use case behavior in tests
2. Verify that use cases are called with correct arguments
3. Test error handling without touching real business logic
4. Keep route tests focused on HTTP concerns (validation, status codes, etc.)

## Quick Start

### Basic Setup

```typescript
import { buildMockedRuntimeUseCases, buildMockMediator } from '@src/tests/fixtures';

describe('My Route Tests', () => {
  let useCases: ReturnType<typeof buildMockedRuntimeUseCases>;
  let mediator: AttachmentServiceMediator;

  beforeEach(async () => {
    // Create mocked use cases
    useCases = buildMockedRuntimeUseCases();
    
    // Create mediator with mocked use cases
    mediator = buildMockMediator(useCases);
    
    // Register your routes with the mediator
    // ... fastify setup
  });
});
```

### Mocking Success Cases

```typescript
it('should create a link successfully', async () => {
  const mockLink = createMockAttachmentLink();
  
  // Mock the use case to return a successful result
  useCases['attachment-link.create'].handle.mockResolvedValue(mockLink);
  
  const response = await fastify.inject({
    method: 'POST',
    url: '/attachments/123/links',
    payload: { entityType: 'IncidentReport', entityId: '456' },
  });
  
  expect(response.statusCode).toBe(201);
  expect(useCases['attachment-link.create'].handle).toHaveBeenCalledOnce();
});
```

### Mocking Error Cases

```typescript
it('should return 404 when attachment not found', async () => {
  // Mock the use case to throw an error
  useCases['attachment-link.create'].handle.mockRejectedValue(
    new NotFoundError('Attachment not found')
  );
  
  const response = await fastify.inject({
    method: 'POST',
    url: '/attachments/123/links',
    payload: { entityType: 'IncidentReport', entityId: '456' },
  });
  
  expect(response.statusCode).toBe(404);
});
```

### Verifying Call Arguments

```typescript
it('should call use case with correct context and request', async () => {
  useCases['attachment-link.create'].handle.mockResolvedValue(mockLink);
  
  await fastify.inject({ method: 'POST', url: '/...' });
  
  expect(useCases['attachment-link.create'].handle).toHaveBeenCalledWith(
    expect.objectContaining({
      principal: mockPrincipal,
      resolvedTenantId: expect.any(UUID),
      logger: expect.any(Object),
    }),
    {
      attachmentId: expect.any(UUID),
      entityType: 'IncidentReport',
      entityId: expect.any(UUID),
      metadata: undefined,
    }
  );
});
```

## Advanced Usage

### Override Specific Use Cases

You can provide custom mocks for specific use cases:

```typescript
const useCases = buildMockedRuntimeUseCases({
  'attachment-link.delete': {
    handle: vi.fn().mockRejectedValue(new ForbiddenError('Access denied'))
  }
});
```

### Multiple Test Scenarios

```typescript
describe('Error scenarios', () => {
  it('handles validation errors', async () => {
    useCases['attachment-link.create'].handle.mockRejectedValue(
      new BadValueError('Invalid entity type')
    );
    // ... test
  });
  
  it('handles authorization errors', async () => {
    useCases['attachment-link.create'].handle.mockRejectedValue(
      new ForbiddenError('Not authorized')
    );
    // ... test
  });
  
  it('handles not found errors', async () => {
    useCases['attachment-link.create'].handle.mockRejectedValue(
      new NotFoundError('Attachment not found')
    );
    // ... test
  });
});
```

### Testing Context Extraction

The mediator automatically extracts context from the request using `extractCtxFromRequest()`. Verify this in your tests:

```typescript
it('should pass correct context to use case', async () => {
  useCases['attachment-link.delete'].handle.mockResolvedValue(undefined);
  
  await fastify.inject({
    method: 'DELETE',
    url: '/attachments/123/links/456',
    headers: {
      'x-tenant-id': 'tenant-uuid',
    },
  });
  
  expect(useCases['attachment-link.delete'].handle).toHaveBeenCalledWith(
    expect.objectContaining({
      principal: expect.objectContaining({
        userId: expect.any(UUID),
        tenantId: expect.any(UUID),
      }),
      resolvedTenantId: expect.any(UUID),
      logger: expect.objectContaining({
        info: expect.any(Function),
        warn: expect.any(Function),
        error: expect.any(Function),
      }),
    }),
    expect.any(Object),
  );
});
```

## Best Practices

### 1. Focus Route Tests on HTTP Concerns

Route tests should verify:
- HTTP status codes
- Request/response schemas
- Query parameter validation
- Header handling
- Error response formats

Business logic should be tested in use case unit tests.

### 2. Use Clear Test Names

```typescript
// ✅ Good
it('should return 201 when link is created successfully')
it('should return 400 for invalid UUID format')
it('should return 404 when attachment does not exist')

// ❌ Bad
it('works')
it('test create')
```

### 3. Clean Up Between Tests

```typescript
afterEach(async () => {
  await fastify.close();
  vi.clearAllMocks(); // Clear all mock call counts
});
```

### 4. Use Fixtures for Test Data

```typescript
const mockLink = createMockAttachmentLink({
  attachmentId: new UUID('123...'),
  entityType: 'IncidentReport',
});
```

### 5. Test Both Success and Error Paths

Every route should have tests for:
- Happy path (successful operation)
- Validation errors (400)
- Not found errors (404)
- Authorization errors (403)
- Any other domain-specific errors

## Examples

See these files for complete examples:
- `features/attachment-links/create-attachment-link/create-attachment-link.route.spec.ts`
- `tests/fixtures.spec.ts`

## Available Mocked Use Cases

Current use case keys:
- `'attachment-link.create'` - Create a link between attachment and entity
- `'attachment-link.delete'` - Delete an attachment link

Check `features/use-cases.ts` for the complete list and their types.
