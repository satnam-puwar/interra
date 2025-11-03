import { describe, it, expect, vi, beforeEach } from 'vitest';
import type { FastifyRequest } from 'fastify';
import type { Principal } from '@intterra/authz';
import { UUID } from '@intterra/shared-domain/value-objects';
import { extractCtxFromRequest } from './extract-ctx-from-request';

describe('extractCtxFromRequest', () => {
  let mockRequest: Partial<FastifyRequest>;
  let mockPrincipal: Principal;

  beforeEach(() => {
    mockPrincipal = {
      userId: new UUID('550e8400-e29b-41d4-a716-446655440000'),
      tenantId: new UUID('660e8400-e29b-41d4-a716-446655440000'),
      authenticated: true,
    };

    mockRequest = {
      principal: mockPrincipal,
      log: {
        warn: vi.fn(),
        info: vi.fn(),
        error: vi.fn(),
        trace: vi.fn(),
      } as unknown as FastifyRequest['log'],
    };
  });

  it('should extract IdentityContext from request.principal', () => {
    const ctx = extractCtxFromRequest(mockRequest as FastifyRequest);

    expect(ctx.principal).toBe(mockPrincipal);
    expect(ctx.principal.userId.attributes.value).toBe('550e8400-e29b-41d4-a716-446655440000');
  });

  it('should extract LoggingContext from request.log', () => {
    const ctx = extractCtxFromRequest(mockRequest as FastifyRequest);

    expect(ctx.logger).toBeDefined();
    expect(ctx.logger.warn).toBeTypeOf('function');
    expect(ctx.logger.info).toBeTypeOf('function');
    expect(ctx.logger.error).toBeTypeOf('function');
    expect(ctx.logger.trace).toBeTypeOf('function');
  });

  it('should wrap Fastify Pino logger methods', () => {
    const ctx = extractCtxFromRequest(mockRequest as FastifyRequest);

    ctx.logger.warn('Test warning', { extra: 'data' });
    expect(mockRequest.log?.warn).toHaveBeenCalledWith(
      { args: [{ extra: 'data' }] },
      'Test warning',
    );

    ctx.logger.info('Test info');
    expect(mockRequest.log?.info).toHaveBeenCalledWith({ args: [] }, 'Test info');

    ctx.logger.error('Test error', 'arg1', 'arg2');
    expect(mockRequest.log?.error).toHaveBeenCalledWith({ args: ['arg1', 'arg2'] }, 'Test error');

    ctx.logger.trace('Test trace');
    expect(mockRequest.log?.trace).toHaveBeenCalledWith({ args: [] }, 'Test trace');
  });

  it('should return a complete Ctx object', () => {
    const ctx = extractCtxFromRequest(mockRequest as FastifyRequest);

    expect(ctx).toHaveProperty('principal');
    expect(ctx).toHaveProperty('logger');
    expect(ctx).toHaveProperty('resolvedTenantId');
  });

  it('should extract resolvedTenantId from request', () => {
    const resolvedTenantId = new UUID('770e8400-e29b-41d4-a716-446655440000');
    mockRequest.resolvedTenantId = resolvedTenantId;

    const ctx = extractCtxFromRequest(mockRequest as FastifyRequest);

    expect(ctx.resolvedTenantId).toBe(resolvedTenantId);
    expect(ctx.resolvedTenantId?.attributes.value).toBe('770e8400-e29b-41d4-a716-446655440000');
  });

  it('should handle missing resolvedTenantId gracefully', () => {
    // Don't set resolvedTenantId on mockRequest
    const ctx = extractCtxFromRequest(mockRequest as FastifyRequest);

    expect(ctx.resolvedTenantId).toBeUndefined();
  });

  it('should include resolvedTenantId different from principal.tenantId', () => {
    const resolvedTenantId = new UUID('999e8400-e29b-41d4-a716-446655440000');
    mockRequest.resolvedTenantId = resolvedTenantId;

    const ctx = extractCtxFromRequest(mockRequest as FastifyRequest);

    // Principal's tenantId
    expect(ctx.principal.tenantId.attributes.value).toBe('660e8400-e29b-41d4-a716-446655440000');
    // Resolved tenantId (different from principal's)
    expect(ctx.resolvedTenantId?.attributes.value).toBe('999e8400-e29b-41d4-a716-446655440000');
  });
});
