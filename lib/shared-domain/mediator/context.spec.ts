import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { EventContext } from '../../event-log';
import { UUID } from '../value-objects';
import { createConsoleLoggingContext, createEventLoggingContext, createPinoLoggingContext, type Ctx } from './context';

describe('createEventLoggingContext', () => {
  let eventCtx: EventContext;

  beforeEach(() => {
    eventCtx = {
      service: 'test-service',
      userId: new UUID(),
      tenantId: new UUID(),
      occurredAt: new Date().toISOString(),
    };
  });

  it('should create an event logging context with the provided event context', () => {
    const context = createEventLoggingContext(eventCtx);

    expect(context.events).toBeDefined();
    expect(context.events.ctx).toEqual(eventCtx);
    expect(context.events.add).toBeDefined();
    expect(typeof context.events.add).toBe('function');
    expect(context.events.recordedEvents).toBeDefined();
    expect(Array.isArray(context.events.recordedEvents)).toBe(true);
  });

  it('should start with empty recorded events', () => {
    const context = createEventLoggingContext(eventCtx);

    expect(context.events.recordedEvents).toHaveLength(0);
  });

  it('should add an event when add is called', () => {
    const context = createEventLoggingContext(eventCtx);

    context.events.add('user.created', { username: 'test-user', email: 'test@example.com' });

    expect(context.events.recordedEvents).toHaveLength(1);
    expect(context.events.recordedEvents[0]?.eventType).toBe('user.created');
  });

  it('should include eventData in the recorded event', () => {
    const context = createEventLoggingContext(eventCtx);
    const eventData = { userId: '123', action: 'login' };

    context.events.add('user.login', eventData);

    const [recordedEvent] = context.events.recordedEvents;
    expect(recordedEvent?.eventData).toEqual(eventData);
  });

  it('should add multiple events', () => {
    const context = createEventLoggingContext(eventCtx);

    context.events.add('user.created', { username: 'user1' });
    context.events.add('user.updated', { username: 'user1-updated' });
    context.events.add('user.deleted', { username: 'user1' });

    expect(context.events.recordedEvents).toHaveLength(3);
    expect(context.events.recordedEvents[0]?.eventType).toBe('user.created');
    expect(context.events.recordedEvents[1]?.eventType).toBe('user.updated');
    expect(context.events.recordedEvents[2]?.eventType).toBe('user.deleted');
  });

  it('should preserve event order', () => {
    const context = createEventLoggingContext(eventCtx);

    for (let i = 0; i < 10; i++) {
      context.events.add(`event.${i}`, { index: i });
    }

    expect(context.events.recordedEvents).toHaveLength(10);
    for (let i = 0; i < 10; i++) {
      expect(context.events.recordedEvents[i]?.eventType).toBe(`event.${i}`);
    }
  });

  it('should include userId from event context in recorded events', () => {
    const userId = new UUID();
    const tenantId = new UUID();
    const ctx: EventContext = {
      service: 'test-service',
      userId,
      tenantId,
      occurredAt: new Date().toISOString(),
    };

    const context = createEventLoggingContext(ctx);
    context.events.add('test.event', { data: 'test' });

    const [event] = context.events.recordedEvents;
    expect(event?.userId).toBe(userId.attributes.value);
  });

  it('should include tenantId from event context in recorded events', () => {
    const userId = new UUID();
    const tenantId = new UUID();
    const ctx: EventContext = {
      service: 'test-service',
      userId,
      tenantId,
      occurredAt: new Date().toISOString(),
    };

    const context = createEventLoggingContext(ctx);
    context.events.add('test.event', { data: 'test' });

    const [event] = context.events.recordedEvents;
    expect(event?.tenantId).toBe(tenantId.attributes.value);
  });

  it('should return recordedEvents as read-only array', () => {
    const context = createEventLoggingContext(eventCtx);
    context.events.add('test.event', { data: 'test' });

    const events = context.events.recordedEvents;
    expect(events).toHaveLength(1);

    // TypeScript type system enforces readonly, but at runtime we can still verify it's an array
    expect(Array.isArray(events)).toBe(true);
  });

  it('should handle different event data types', () => {
    const context = createEventLoggingContext(eventCtx);

    context.events.add('event.string', { message: 'hello' });
    context.events.add('event.number', { count: 42 });
    context.events.add('event.boolean', { isActive: true });
    context.events.add('event.object', { nested: { value: 'test' } });
    context.events.add('event.array', { items: [1, 2, 3] });

    expect(context.events.recordedEvents).toHaveLength(5);
    expect(context.events.recordedEvents[0]?.eventData).toEqual({ message: 'hello' });
    expect(context.events.recordedEvents[1]?.eventData).toEqual({ count: 42 });
    expect(context.events.recordedEvents[2]?.eventData).toEqual({ isActive: true });
    expect(context.events.recordedEvents[3]?.eventData).toEqual({ nested: { value: 'test' } });
    expect(context.events.recordedEvents[4]?.eventData).toEqual({ items: [1, 2, 3] });
  });

  it('should support optional event context fields', () => {
    const ctx: EventContext = {
      service: 'test-service',
      userId: new UUID(),
      tenantId: new UUID(),
      occurredAt: new Date().toISOString(),
      correlationId: 'correlation-123',
      sessionId: 'session-456',
      ipAddress: '192.168.1.1',
      userAgent: 'Mozilla/5.0',
    };

    const context = createEventLoggingContext(ctx);
    context.events.add('test.event', { data: 'test' });

    const [event] = context.events.recordedEvents;
    expect(event?.correlationId).toBe('correlation-123');
    expect(event?.sessionId).toBe('session-456');
    expect(event?.ipAddress).toBe('192.168.1.1');
    expect(event?.userAgent).toBe('Mozilla/5.0');
  });
});

describe('createConsoleLoggingContext', () => {
  let consoleWarnSpy: ReturnType<typeof vi.spyOn>;
  let consoleInfoSpy: ReturnType<typeof vi.spyOn>;
  let consoleErrorSpy: ReturnType<typeof vi.spyOn>;
  let consoleTraceSpy: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    consoleWarnSpy = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    consoleInfoSpy = vi.spyOn(console, 'info').mockImplementation(() => undefined);
    consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    consoleTraceSpy = vi.spyOn(console, 'trace').mockImplementation(() => undefined);
  });

  it('should create a logging context with console methods', () => {
    const context = createConsoleLoggingContext();

    expect(context.logger).toBeDefined();
    expect(context.logger.warn).toBeDefined();
    expect(context.logger.info).toBeDefined();
    expect(context.logger.error).toBeDefined();
    expect(context.logger.trace).toBeDefined();
  });

  it('should call console.warn when logger.warn is called', () => {
    const context = createConsoleLoggingContext();

    context.logger.warn('warning message', { key: 'value' });

    expect(consoleWarnSpy).toHaveBeenCalledWith('warning message', { key: 'value' });
  });

  it('should call console.info when logger.info is called', () => {
    const context = createConsoleLoggingContext();

    context.logger.info('info message', 'arg1', 'arg2');

    expect(consoleInfoSpy).toHaveBeenCalledWith('info message', 'arg1', 'arg2');
  });

  it('should call console.error when logger.error is called', () => {
    const context = createConsoleLoggingContext();

    context.logger.error('error message', new Error('test error'));

    expect(consoleErrorSpy).toHaveBeenCalledWith('error message', new Error('test error'));
  });

  it('should call console.trace when logger.trace is called', () => {
    const context = createConsoleLoggingContext();

    context.logger.trace('trace message');

    expect(consoleTraceSpy).toHaveBeenCalledWith('trace message');
  });

  it('should support multiple arguments', () => {
    const context = createConsoleLoggingContext();

    context.logger.info('message', 1, true, { obj: 'value' }, ['array']);

    expect(consoleInfoSpy).toHaveBeenCalledWith('message', 1, true, { obj: 'value' }, ['array']);
  });

  it('should support no additional arguments', () => {
    const context = createConsoleLoggingContext();

    context.logger.warn('standalone warning');

    expect(consoleWarnSpy).toHaveBeenCalledWith('standalone warning');
  });
});

describe('createPinoLoggingContext', () => {
  it('should create a logging context with pino logger', () => {
    const context = createPinoLoggingContext();

    expect(context.logger).toBeDefined();
    expect(context.logger.warn).toBeDefined();
    expect(context.logger.info).toBeDefined();
    expect(context.logger.error).toBeDefined();
    expect(context.logger.trace).toBeDefined();
  });

  it('should have logger methods that are functions', () => {
    const context = createPinoLoggingContext();

    expect(typeof context.logger.warn).toBe('function');
    expect(typeof context.logger.info).toBe('function');
    expect(typeof context.logger.error).toBe('function');
    expect(typeof context.logger.trace).toBe('function');
  });

  it('should call pino logger methods without throwing', () => {
    const context = createPinoLoggingContext();

    expect(() => context.logger.warn('warning', { data: 'test' })).not.toThrow();
    expect(() => context.logger.info('info', { data: 'test' })).not.toThrow();
    expect(() => context.logger.error('error', { data: 'test' })).not.toThrow();
    expect(() => context.logger.trace('trace', { data: 'test' })).not.toThrow();
  });

  it('should handle multiple arguments', () => {
    const context = createPinoLoggingContext();

    expect(() => context.logger.info('message', 'arg1', { obj: 'test' }, 123)).not.toThrow();
  });

  it('should create a new pino instance each time', () => {
    const context1 = createPinoLoggingContext();
    const context2 = createPinoLoggingContext();

    // Each context should have its own logger instance
    expect(context1.logger).not.toBe(context2.logger);
  });
});

describe('Context type composition', () => {
  it('should compose Ctx from all context types', () => {
    const userId = new UUID();
    const tenantId = new UUID();
    const resolvedTenantId = new UUID();

    const eventCtx: EventContext = {
      service: 'test-service',
      userId,
      tenantId,
      occurredAt: new Date().toISOString(),
    };

    const loggingContext = createConsoleLoggingContext();
    const eventLoggingContext = createEventLoggingContext(eventCtx);

    const ctx: Ctx = {
      ...loggingContext,
      principal: {
        authenticated: true,
        userId,
        tenantId,
      },
      resolvedTenantId,
      ...eventLoggingContext,
    };

    expect(ctx.logger).toBeDefined();
    expect(ctx.principal).toBeDefined();
    expect(ctx.resolvedTenantId).toBe(resolvedTenantId);
    expect(ctx.events).toBeDefined();
    expect(ctx.events.ctx).toEqual(eventCtx);
  });

  it('should support authenticated principal', () => {
    const userId = new UUID();
    const tenantId = new UUID();

    const ctx: Ctx = {
      logger: {
        warn: vi.fn(),
        info: vi.fn(),
        error: vi.fn(),
        trace: vi.fn(),
      },
      principal: {
        authenticated: true,
        userId,
        tenantId,
      },
      resolvedTenantId: tenantId,
      events: {
        ctx: {
          service: 'test',
          userId,
          tenantId,
          occurredAt: new Date().toISOString(),
        },
        add: vi.fn(),
        recordedEvents: [],
      },
    };

    expect(ctx.principal.authenticated).toBe(true);
    if (ctx.principal.authenticated) {
      expect(ctx.principal.userId).toBe(userId);
      expect(ctx.principal.tenantId).toBe(tenantId);
    }
  });

  it('should support unauthenticated principal', () => {
    const tenantId = new UUID();

    const ctx: Ctx = {
      logger: {
        warn: vi.fn(),
        info: vi.fn(),
        error: vi.fn(),
        trace: vi.fn(),
      },
      principal: {
        authenticated: false,
        userId: new UUID(),
        tenantId: new UUID(),
      },
      resolvedTenantId: tenantId,
      events: {
        ctx: {
          service: 'test',
          userId: new UUID(),
          tenantId: new UUID(),
          occurredAt: new Date().toISOString(),
        },
        add: vi.fn(),
        recordedEvents: [],
      },
    };

    expect(ctx.principal.authenticated).toBe(false);
  });
});
