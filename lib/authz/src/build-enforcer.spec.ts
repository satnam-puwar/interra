import { ConfigurationError } from '@intterra/errors';
import * as casbin from 'casbin';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { __resetEnforcerMemo__, addWatcherToEnforcer, buildEnforcer } from './build-enforcer';

vi.mock('casbin', () => ({
  newEnforcer: vi.fn((...args) => ({ args, setWatcher: vi.fn(), loadPolicy: vi.fn() })),
}));

vi.mock('casbin-basic-adapter', () => ({
  BasicAdapter: { newAdapter: vi.fn(() => ({})) },
}));

vi.mock('pg', () => ({
  Client: vi.fn().mockImplementation(() => ({})),
}));

vi.mock('@casbin/redis-watcher', () => ({
  RedisWatcher: {
    newWatcher: vi.fn(() => {
      return { setUpdateCallback: vi.fn() };
    }),
  },
}));

describe('buildEnforcer', () => {
  const OLD_ENV = process.env;

  beforeEach(() => {
    __resetEnforcerMemo__();
    vi.clearAllMocks();
    process.env = { ...OLD_ENV };
  });

  afterEach(() => {
    process.env = OLD_ENV;
  });

  it('should build a csv enforcer with default paths', async () => {
    process.env.CASBIN_ENFORCER_MODEL_PATH = '';
    process.env.CASBIN_ENFORCER_POLICY_PATH = '';
    const enforcer = await buildEnforcer('csv');
    expect(casbin.newEnforcer).toHaveBeenCalled();
    expect(enforcer).toHaveProperty('args');
  });

  it('should build a csv enforcer with custom paths', async () => {
    process.env.CASBIN_ENFORCER_MODEL_PATH = 'model.conf';
    process.env.CASBIN_ENFORCER_POLICY_PATH = 'policy.csv';
    const enforcer = await buildEnforcer('csv');
    expect(casbin.newEnforcer).toHaveBeenCalled();
    expect(enforcer).toHaveProperty('args');
  });

  it('should throw if unknown driver is provided', async () => {
    await expect(buildEnforcer('foo')).rejects.toThrow(ConfigurationError);
  });

  it('should throw if pg driver and no connection string', async () => {
    process.env.CASBIN_PG_CONNECTION_STRING = '';
    await expect(buildEnforcer('pg')).rejects.toThrow();
  });

  it('should build a pg enforcer with connection string', async () => {
    process.env.CASBIN_PG_CONNECTION_STRING = 'postgres://user:pass@localhost/db';
    const enforcer = await buildEnforcer('pg');
    expect(casbin.newEnforcer).toHaveBeenCalled();
    expect(enforcer).toHaveProperty('args');
  });
});

describe('addWatcherToEnforcer', () => {
  it('should add a Redis watcher if CASBIN_REDIS is set', async () => {
    process.env.CASBIN_REDIS = 'redis://localhost:6379';
    const enforcer = { setWatcher: vi.fn(), loadPolicy: vi.fn() } as any;
    await addWatcherToEnforcer(enforcer);
    expect(enforcer.setWatcher).toHaveBeenCalled();
  });

  it('should not add a watcher if CASBIN_REDIS is not set', async () => {
    delete process.env.CASBIN_REDIS;
    const enforcer = { setWatcher: vi.fn(), loadPolicy: vi.fn() } as any;
    await expect(addWatcherToEnforcer(enforcer)).resolves.toBeUndefined();
    expect(enforcer.setWatcher).not.toHaveBeenCalled();
  });
});
