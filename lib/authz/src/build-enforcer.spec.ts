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
  beforeEach(() => {
    __resetEnforcerMemo__();
    vi.clearAllMocks();
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('should build a csv enforcer with default paths', async () => {
    vi.stubEnv('CASBIN_ENFORCER_MODEL_PATH', '');
    vi.stubEnv('CASBIN_ENFORCER_POLICY_PATH', '');
    const enforcer = await buildEnforcer('csv');
    expect(casbin.newEnforcer).toHaveBeenCalled();
    expect(enforcer).toHaveProperty('args');
  });

  it('should build a csv enforcer with custom paths', async () => {
    vi.stubEnv('CASBIN_ENFORCER_MODEL_PATH', 'model.conf');
    vi.stubEnv('CASBIN_ENFORCER_POLICY_PATH', 'policy.csv');

    const enforcer = await buildEnforcer('csv');
    expect(casbin.newEnforcer).toHaveBeenCalled();
    expect(enforcer).toHaveProperty('args');
  });

  it('should throw if unknown driver is provided', async () => {
    await expect(buildEnforcer('foo')).rejects.toThrow(ConfigurationError);
  });

  it('should throw if pg driver and no connection string', async () => {
    vi.stubEnv('CASBIN_ENFORCER_MODEL_PATH', '');
    await expect(buildEnforcer('pg')).rejects.toThrow();
  });

  it('should build a pg enforcer with connection string', async () => {
    vi.stubEnv('CASBIN_PG_CONNECTION_STRING', 'postgres://user:pass@localhost/db');
    const enforcer = await buildEnforcer('pg');
    expect(casbin.newEnforcer).toHaveBeenCalled();
    expect(enforcer).toHaveProperty('args');
  });
});

describe('addWatcherToEnforcer', () => {
  beforeEach(() => {
    vi.unstubAllEnvs();
  });

  it('should add a Redis watcher if CASBIN_REDIS is set', async () => {
    vi.stubEnv('CASBIN_REDIS', 'redis://localhost:6379');
    const enforcer = { setWatcher: vi.fn(), loadPolicy: vi.fn() } as any;
    await addWatcherToEnforcer(enforcer);
    expect(enforcer.setWatcher).toHaveBeenCalled();
  });

  it('should not add a watcher if CASBIN_REDIS is not set', async () => {
    vi.stubEnv('CASBIN_REDIS', undefined);
    const enforcer = { setWatcher: vi.fn(), loadPolicy: vi.fn() } as any;
    await expect(addWatcherToEnforcer(enforcer)).resolves.toBeUndefined();
    expect(enforcer.setWatcher).not.toHaveBeenCalled();
  });
});
