import { describe, it, expect } from 'vitest';
import { defineUseCase } from './define-use-case';
import type { KeyedUseCase, Handler } from './use-case';

describe('defineUseCase', () => {
  interface TestContext {
    userId: string;
    logger: { log: (msg: string) => void };
  }

  interface TestDependencies {
    repository: { findById: (id: string) => Promise<string> };
    service: { process: (data: string) => string };
  }

  type TestRequest = { id: string };
  type TestResponse = { result: string };

  it('should create a keyed use case with the provided key', () => {
    const key = 'test.useCase' as const;
    const build = (deps: TestDependencies): Handler<TestContext, TestRequest, TestResponse> => {
      return async (_ctx: TestContext, req: TestRequest): Promise<TestResponse> => {
        const data = await deps.repository.findById(req.id);
        return { result: deps.service.process(data) };
      };
    };

    const createUseCase = defineUseCase<TestContext, TestDependencies, typeof key, TestRequest, TestResponse>(
      key,
      build,
    );

    const deps: TestDependencies = {
      repository: { findById: async (id: string) => Promise.resolve(`data-${id}`) },
      service: { process: (data: string) => data.toUpperCase() },
    };

    const useCase = createUseCase(deps);

    expect(useCase.key).toBe(key);
    expect(useCase.handle).toBeDefined();
    expect(typeof useCase.handle).toBe('function');
  });

  it('should create a handler that can be executed', async () => {
    const key = 'test.execute' as const;
    const build = (deps: TestDependencies): Handler<TestContext, TestRequest, TestResponse> => {
      return async (_ctx: TestContext, req: TestRequest): Promise<TestResponse> => {
        const data = await deps.repository.findById(req.id);
        return { result: deps.service.process(data) };
      };
    };

    const createUseCase = defineUseCase<TestContext, TestDependencies, typeof key, TestRequest, TestResponse>(
      key,
      build,
    );

    const deps: TestDependencies = {
      repository: { findById: async (id: string) => Promise.resolve(`data-${id}`) },
      service: { process: (data: string) => data.toUpperCase() },
    };

    const useCase = createUseCase(deps);
    const ctx: TestContext = {
      userId: 'user-123',
      logger: { log: () => undefined },
    };

    const result = await useCase.handle(ctx, { id: 'test-id' });

    expect(result.result).toBe('DATA-TEST-ID');
  });

  it('should support synchronous handlers', () => {
    const key = 'test.sync' as const;
    const build = (_deps: TestDependencies): Handler<TestContext, TestRequest, TestResponse> => {
      return (_ctx: TestContext, req: TestRequest): TestResponse => {
        return { result: `sync-${req.id}` };
      };
    };

    const createUseCase = defineUseCase<TestContext, TestDependencies, typeof key, TestRequest, TestResponse>(
      key,
      build,
    );

    const deps: TestDependencies = {
      repository: { findById: async (id: string) => Promise.resolve(id) },
      service: { process: (data: string) => data },
    };

    const useCase = createUseCase(deps);
    const ctx: TestContext = {
      userId: 'user-123',
      logger: { log: () => undefined },
    };

    const result = useCase.handle(ctx, { id: 'sync-test' });

    expect(result).toEqual({ result: 'sync-sync-test' });
  });

  it('should support void request and response types', async () => {
    const key = 'test.void' as const;
    type VoidDeps = { counter: { increment: () => number } };

    const build = (deps: VoidDeps): Handler<TestContext, void, void> => {
      return (_ctx: TestContext): void => {
        deps.counter.increment();
      };
    };

    const createUseCase = defineUseCase<TestContext, VoidDeps, typeof key, void, void>(key, build);

    let count = 0;
    const deps: VoidDeps = {
      counter: { increment: () => ++count },
    };

    const useCase = createUseCase(deps);
    const ctx: TestContext = {
      userId: 'user-123',
      logger: { log: () => undefined },
    };

    await useCase.handle(ctx);

    expect(count).toBe(1);
  });

  it('should allow dependencies to be accessed in the handler', async () => {
    const key = 'test.dependencies' as const;
    const build = (deps: TestDependencies): Handler<TestContext, TestRequest, TestResponse> => {
      return async (ctx: TestContext, req: TestRequest): Promise<TestResponse> => {
        ctx.logger.log(`Processing ${req.id}`);
        const data = await deps.repository.findById(req.id);
        return { result: deps.service.process(data) };
      };
    };

    const createUseCase = defineUseCase<TestContext, TestDependencies, typeof key, TestRequest, TestResponse>(
      key,
      build,
    );

    const logs: string[] = [];
    const deps: TestDependencies = {
      repository: { findById: async (id: string) => Promise.resolve(`found-${id}`) },
      service: { process: (data: string) => `processed-${data}` },
    };

    const useCase = createUseCase(deps);
    const ctx: TestContext = {
      userId: 'user-456',
      logger: { log: (msg: string) => logs.push(msg) },
    };

    const result = await useCase.handle(ctx, { id: 'item-1' });

    expect(result.result).toBe('processed-found-item-1');
    expect(logs).toContain('Processing item-1');
  });

  it('should create multiple use cases with different keys', () => {
    const key1 = 'test.useCase1' as const;
    const key2 = 'test.useCase2' as const;

    const build1 = (_deps: TestDependencies): Handler<TestContext, TestRequest, TestResponse> => {
      return async (_ctx: TestContext, req: TestRequest): Promise<TestResponse> => {
        return Promise.resolve({ result: `useCase1-${req.id}` });
      };
    };

    const build2 = (_deps: TestDependencies): Handler<TestContext, TestRequest, TestResponse> => {
      return async (_ctx: TestContext, req: TestRequest): Promise<TestResponse> => {
        return Promise.resolve({ result: `useCase2-${req.id}` });
      };
    };

    const createUseCase1 = defineUseCase<TestContext, TestDependencies, typeof key1, TestRequest, TestResponse>(
      key1,
      build1,
    );
    const createUseCase2 = defineUseCase<TestContext, TestDependencies, typeof key2, TestRequest, TestResponse>(
      key2,
      build2,
    );

    const deps: TestDependencies = {
      repository: { findById: async (id: string) => Promise.resolve(id) },
      service: { process: (data: string) => data },
    };

    const useCase1 = createUseCase1(deps);
    const useCase2 = createUseCase2(deps);

    expect(useCase1.key).toBe(key1);
    expect(useCase2.key).toBe(key2);
    expect(useCase1.key).not.toBe(useCase2.key);
  });

  it('should preserve the handler behavior with different dependency instances', async () => {
    const key = 'test.multiInstance' as const;
    const build = (deps: TestDependencies): Handler<TestContext, TestRequest, TestResponse> => {
      return async (_ctx: TestContext, req: TestRequest): Promise<TestResponse> => {
        const data = await deps.repository.findById(req.id);
        return { result: deps.service.process(data) };
      };
    };

    const createUseCase = defineUseCase<TestContext, TestDependencies, typeof key, TestRequest, TestResponse>(
      key,
      build,
    );

    const deps1: TestDependencies = {
      repository: { findById: async (id: string) => Promise.resolve(`repo1-${id}`) },
      service: { process: (data: string) => data.toUpperCase() },
    };

    const deps2: TestDependencies = {
      repository: { findById: async (id: string) => Promise.resolve(`repo2-${id}`) },
      service: { process: (data: string) => data.toLowerCase() },
    };

    const useCase1 = createUseCase(deps1);
    const useCase2 = createUseCase(deps2);

    const ctx: TestContext = {
      userId: 'user-123',
      logger: { log: () => undefined },
    };

    const result1 = await useCase1.handle(ctx, { id: 'test' });
    const result2 = await useCase2.handle(ctx, { id: 'test' });

    expect(result1.result).toBe('REPO1-TEST');
    expect(result2.result).toBe('repo2-test');
  });

  it('should type-check that returned object conforms to KeyedUseCase interface', () => {
    const key = 'test.typeCheck' as const;
    const build = (_deps: TestDependencies): Handler<TestContext, TestRequest, TestResponse> => {
      return async (_ctx: TestContext, req: TestRequest): Promise<TestResponse> => {
        return Promise.resolve({ result: req.id });
      };
    };

    const createUseCase = defineUseCase<TestContext, TestDependencies, typeof key, TestRequest, TestResponse>(
      key,
      build,
    );

    const deps: TestDependencies = {
      repository: { findById: async (id: string) => Promise.resolve(id) },
      service: { process: (data: string) => data },
    };

    const useCase: KeyedUseCase<TestContext, typeof key, TestRequest, TestResponse> = createUseCase(deps);

    expect(useCase.key).toBe(key);
    expect(useCase.handle).toBeDefined();
  });
});
