import { beforeEach, describe, expect, it, vi } from 'vitest';
import { UUID } from '@intterra/shared-domain/value-objects';
import { createConsoleLoggingContext, createPinoLoggingContext, type Ctx } from './context';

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

    const loggingContext = createConsoleLoggingContext();

    const ctx: Ctx = {
      ...loggingContext,
      principal: {
        authenticated: true,
        userId,
        tenantId,
      },
      resolvedTenantId,
    };

    expect(ctx.logger).toBeDefined();
    expect(ctx.principal).toBeDefined();
    expect(ctx.resolvedTenantId).toBe(resolvedTenantId);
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
    };

    expect(ctx.principal.authenticated).toBe(true);
    if (ctx.principal.authenticated === true) {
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
    };

    expect(ctx.principal.authenticated).toBe(false);
  });
});
