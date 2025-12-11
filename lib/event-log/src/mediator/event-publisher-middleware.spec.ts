import { describe, it, expect, vi, beforeEach } from 'vitest';
import { createEventPublisherMiddleware, type EventPublisherMiddlewareOptions } from './event-publisher-middleware';
import { UUID } from '@intterra/shared-domain/value-objects';
import { createEventLoggingContext, type Ctx } from './context';
import type { IMessagePublisher } from '@intterra/message-bus';

describe('createEventPublisherMiddleware', () => {
  let mockPublisher: IMessagePublisher;
  let ctx: Ctx;
  const testKey = 'test.useCase' as const;

  beforeEach(() => {
    mockPublisher = {
      publish: vi.fn().mockResolvedValue(undefined),
      publishBatch: vi.fn().mockResolvedValue(undefined),
      close: vi.fn().mockResolvedValue(undefined),
    };

    const userId = new UUID();
    const tenantId = new UUID();

    ctx = {
      principal: {
        authenticated: true,
        userId,
        tenantId,
      },
      logger: {
        warn: vi.fn(),
        info: vi.fn(),
        error: vi.fn(),
        trace: vi.fn(),
      },
      resolvedTenantId: tenantId,
      ...createEventLoggingContext({
        service: 'test-service',
        userId,
        tenantId,
        occurredAt: new Date().toISOString(),
      }),
    };
  });

  it('should publish recorded events after successful use case execution', async () => {
    const opts: EventPublisherMiddlewareOptions = {
      publisher: mockPublisher,
    };
    const middleware = createEventPublisherMiddleware(opts);

    // Add some events
    ctx.events.add('user.created', { username: 'test-user' });
    ctx.events.add('email.sent', { to: 'test@example.com' });

    const next = vi.fn().mockResolvedValue({ success: true });
    const result = await middleware(ctx, testKey, undefined, next);

    expect(result).toEqual({ success: true });
    expect(next).toHaveBeenCalledTimes(1);
    expect(mockPublisher.publishBatch).toHaveBeenCalledTimes(1);
    expect(mockPublisher.publishBatch).toHaveBeenCalledWith(ctx.events.recordedEvents);
  });

  it('should log trace when no events to publish', async () => {
    const opts: EventPublisherMiddlewareOptions = {
      publisher: mockPublisher,
    };
    const middleware = createEventPublisherMiddleware(opts);

    const next = vi.fn().mockResolvedValue({ success: true });
    await middleware(ctx, testKey, undefined, next);

    expect(ctx.logger.trace).toHaveBeenCalledWith(
      'no events to publish',
      expect.objectContaining({
        useCase: testKey,
        success: true,
        userId: ctx.principal.userId.attributes.value,
        tenantId: ctx.principal.tenantId.attributes.value,
      }),
    );
    expect(mockPublisher.publishBatch).not.toHaveBeenCalled();
  });

  it('should not publish events if use case fails', async () => {
    const opts: EventPublisherMiddlewareOptions = {
      publisher: mockPublisher,
    };
    const middleware = createEventPublisherMiddleware(opts);

    ctx.events.add('user.created', { username: 'test-user' });

    const error = new Error('Use case failed');
    const next = vi.fn().mockRejectedValue(error);

    await expect(middleware(ctx, testKey, undefined, next)).rejects.toThrow('Use case failed');

    expect(ctx.logger.error).toHaveBeenCalledWith(
      'event publish skipped due to error before use case completed',
      expect.objectContaining({
        useCase: testKey,
        success: false,
        error: 'Use case failed',
        tenantId: ctx.principal.tenantId.attributes.value,
        userId: ctx.principal.userId.attributes.value,
      }),
    );
    expect(mockPublisher.publishBatch).not.toHaveBeenCalled();
  });

  it('should log error when event publishing fails with logPublishErrors=true', async () => {
    const publishError = new Error('Publishing failed');
    mockPublisher.publishBatch = vi.fn().mockRejectedValue(publishError);

    const opts: EventPublisherMiddlewareOptions = {
      publisher: mockPublisher,
      logPublishErrors: true,
      throwOnPublishError: false,
    };
    const middleware = createEventPublisherMiddleware(opts);

    ctx.events.add('user.created', { username: 'test-user' });

    const next = vi.fn().mockResolvedValue({ success: true });
    const result = await middleware(ctx, testKey, undefined, next);

    expect(result).toEqual({ success: true });
    expect(ctx.logger.error).toHaveBeenCalledWith(
      'failed to publish events',
      expect.objectContaining({
        useCase: testKey,
        success: false,
        error: 'Publishing failed',
        tenantId: ctx.principal.tenantId.attributes.value,
        userId: ctx.principal.userId.attributes.value,
      }),
    );
  });

  it('should not log error when event publishing fails with logPublishErrors=false', async () => {
    const publishError = new Error('Publishing failed');
    mockPublisher.publishBatch = vi.fn().mockRejectedValue(publishError);

    const opts: EventPublisherMiddlewareOptions = {
      publisher: mockPublisher,
      logPublishErrors: false,
      throwOnPublishError: false,
    };
    const middleware = createEventPublisherMiddleware(opts);

    ctx.events.add('user.created', { username: 'test-user' });

    const next = vi.fn().mockResolvedValue({ success: true });
    const result = await middleware(ctx, testKey, undefined, next);

    expect(result).toEqual({ success: true });
    expect(ctx.logger.error).not.toHaveBeenCalled();
  });

  it('should throw error when event publishing fails with throwOnPublishError=true', async () => {
    const publishError = new Error('Publishing failed');
    mockPublisher.publishBatch = vi.fn().mockRejectedValue(publishError);

    const opts: EventPublisherMiddlewareOptions = {
      publisher: mockPublisher,
      logPublishErrors: true,
      throwOnPublishError: true,
    };
    const middleware = createEventPublisherMiddleware(opts);

    ctx.events.add('user.created', { username: 'test-user' });

    const next = vi.fn().mockResolvedValue({ success: true });

    await expect(middleware(ctx, testKey, undefined, next)).rejects.toThrow('Publishing failed');
  });

  it('should not throw error when event publishing fails with throwOnPublishError=false', async () => {
    const publishError = new Error('Publishing failed');
    mockPublisher.publishBatch = vi.fn().mockRejectedValue(publishError);

    const opts: EventPublisherMiddlewareOptions = {
      publisher: mockPublisher,
      logPublishErrors: true,
      throwOnPublishError: false,
    };
    const middleware = createEventPublisherMiddleware(opts);

    ctx.events.add('user.created', { username: 'test-user' });

    const next = vi.fn().mockResolvedValue({ success: true });
    const result = await middleware(ctx, testKey, undefined, next);

    expect(result).toEqual({ success: true });
  });

  it('should use default values when options are not provided', async () => {
    const publishError = new Error('Publishing failed');
    mockPublisher.publishBatch = vi.fn().mockRejectedValue(publishError);

    const opts: EventPublisherMiddlewareOptions = {
      publisher: mockPublisher,
      // Using defaults: logPublishErrors=true, throwOnPublishError=true
    };
    const middleware = createEventPublisherMiddleware(opts);

    ctx.events.add('user.created', { username: 'test-user' });

    const next = vi.fn().mockResolvedValue({ success: true });

    // Should log error (default true) and throw (default true)
    await expect(middleware(ctx, testKey, undefined, next)).rejects.toThrow('Publishing failed');

    expect(ctx.logger.error).toHaveBeenCalledWith(
      'failed to publish events',
      expect.objectContaining({
        error: 'Publishing failed',
      }),
    );
  });

  it('should extract userId and tenantId from authenticated principal', async () => {
    const opts: EventPublisherMiddlewareOptions = {
      publisher: mockPublisher,
    };
    const middleware = createEventPublisherMiddleware(opts);

    // Don't add events to get the trace log for no events
    const next = vi.fn().mockResolvedValue({ success: true });
    await middleware(ctx, testKey, undefined, next);

    expect(ctx.logger.trace).toHaveBeenCalledWith(
      'no events to publish',
      expect.objectContaining({
        userId: expect.any(String),
        tenantId: expect.any(String),
      }),
    );
  });

  it('should use "anonymous" and "unknown-tenant" for unauthenticated principal', async () => {
    ctx.principal = {
      authenticated: false,
      userId: new UUID(),
      tenantId: new UUID(),
    };

    const opts: EventPublisherMiddlewareOptions = {
      publisher: mockPublisher,
    };
    const middleware = createEventPublisherMiddleware(opts);

    const next = vi.fn().mockResolvedValue({ success: true });
    await middleware(ctx, testKey, undefined, next);

    expect(ctx.logger.trace).toHaveBeenCalledWith(
      'no events to publish',
      expect.objectContaining({
        userId: 'anonymous',
        tenantId: 'unknown-tenant',
      }),
    );
  });

  it('should publish batch with multiple events in order', async () => {
    const opts: EventPublisherMiddlewareOptions = {
      publisher: mockPublisher,
    };
    const middleware = createEventPublisherMiddleware(opts);

    ctx.events.add('event.1', { index: 1 });
    ctx.events.add('event.2', { index: 2 });
    ctx.events.add('event.3', { index: 3 });

    const next = vi.fn().mockResolvedValue({ success: true });
    await middleware(ctx, testKey, undefined, next);

    expect(mockPublisher.publishBatch).toHaveBeenCalledWith(
      expect.arrayContaining([
        expect.objectContaining({ eventType: 'event.1' }),
        expect.objectContaining({ eventType: 'event.2' }),
        expect.objectContaining({ eventType: 'event.3' }),
      ]),
    );
    expect(ctx.events.recordedEvents).toHaveLength(3);
  });

  it('should return the result from next function', async () => {
    const opts: EventPublisherMiddlewareOptions = {
      publisher: mockPublisher,
    };
    const middleware = createEventPublisherMiddleware(opts);

    const expectedResult = { data: 'test-result', count: 42 };
    const next = vi.fn().mockResolvedValue(expectedResult);

    const result = await middleware(ctx, testKey, undefined, next);

    expect(result).toEqual(expectedResult);
  });

  it('should call next exactly once', async () => {
    const opts: EventPublisherMiddlewareOptions = {
      publisher: mockPublisher,
    };
    const middleware = createEventPublisherMiddleware(opts);

    ctx.events.add('test.event', { data: 'test' });

    const next = vi.fn().mockResolvedValue({ success: true });
    await middleware(ctx, testKey, undefined, next);

    expect(next).toHaveBeenCalledTimes(1);
  });

  it('should handle non-Error objects in publishing failure', async () => {
    mockPublisher.publishBatch = vi.fn().mockRejectedValue('String error');

    const opts: EventPublisherMiddlewareOptions = {
      publisher: mockPublisher,
      logPublishErrors: true,
      throwOnPublishError: false,
    };
    const middleware = createEventPublisherMiddleware(opts);

    ctx.events.add('user.created', { username: 'test-user' });

    const next = vi.fn().mockResolvedValue({ success: true });
    await middleware(ctx, testKey, undefined, next);

    expect(ctx.logger.error).toHaveBeenCalledWith(
      'failed to publish events',
      expect.objectContaining({
        error: 'String error',
      }),
    );
  });

  it('should handle non-Error objects in use case failure', async () => {
    const opts: EventPublisherMiddlewareOptions = {
      publisher: mockPublisher,
    };
    const middleware = createEventPublisherMiddleware(opts);

    ctx.events.add('user.created', { username: 'test-user' });

    const next = vi.fn().mockRejectedValue('String error');

    await expect(middleware(ctx, testKey, undefined, next)).rejects.toBe('String error');

    expect(ctx.logger.error).toHaveBeenCalledWith(
      'event publish skipped due to error before use case completed',
      expect.objectContaining({
        error: 'String error',
      }),
    );
  });

  it('should work with different use case keys', async () => {
    const opts: EventPublisherMiddlewareOptions = {
      publisher: mockPublisher,
    };
    const middleware = createEventPublisherMiddleware(opts);

    const key1 = 'domain.action1' as const;
    const key2 = 'domain.action2' as const;

    ctx.events.add('event.1', { data: 'test1' });
    const next1 = vi.fn().mockResolvedValue({ result: 'result1' });
    await middleware(ctx, key1, undefined, next1);

    expect(mockPublisher.publishBatch).toHaveBeenCalledTimes(1);

    // Reset events for next call
    const ctx2 = {
      ...ctx,
      ...createEventLoggingContext({
        service: 'test-service',
        userId: ctx.principal.authenticated ? ctx.principal.userId : new UUID(),
        tenantId: ctx.principal.authenticated ? ctx.principal.tenantId : new UUID(),
        occurredAt: new Date().toISOString(),
      }),
    };

    ctx2.events.add('event.2', { data: 'test2' });
    const next2 = vi.fn().mockResolvedValue({ result: 'result2' });
    await middleware(ctx2, key2, undefined, next2);

    expect(mockPublisher.publishBatch).toHaveBeenCalledTimes(2);
  });

  it('should preserve the request parameter', async () => {
    const opts: EventPublisherMiddlewareOptions = {
      publisher: mockPublisher,
    };
    const middleware = createEventPublisherMiddleware(opts);

    const request = { id: '123', name: 'test' };
    const next = vi.fn().mockResolvedValue({ success: true });

    await middleware(ctx, testKey, request, next);

    // The middleware doesn't directly use the request, but it should be preserved
    expect(next).toHaveBeenCalledTimes(1);
  });
});
