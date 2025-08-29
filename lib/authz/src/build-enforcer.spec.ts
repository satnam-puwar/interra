import * as casbin from 'casbin';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  buildEnforcer,
  getDefaultCSVEnforcerOptions,
  getDefaultEnforcerOptions,
  getDefaultPGEnforcerOptions,
} from './build-enforcer';
import { ConfigurationError } from '@intterra/errors';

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
    vi.clearAllMocks();
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('should build a csv enforcer with default paths', async () => {
    vi.stubEnv('CASBIN_ENFORCER_MODEL_PATH', '');
    vi.stubEnv('CASBIN_ENFORCER_POLICY_PATH', '');
    const enforcer = await buildEnforcer('csv', getDefaultCSVEnforcerOptions());
    expect(casbin.newEnforcer).toHaveBeenCalled();
    expect(enforcer).toHaveProperty('args');
  });

  it('should build a csv enforcer with custom paths', async () => {
    vi.stubEnv('CASBIN_ENFORCER_MODEL_PATH', 'model.conf');
    vi.stubEnv('CASBIN_ENFORCER_POLICY_PATH', 'policy.csv');

    const enforcer = await buildEnforcer('csv', getDefaultCSVEnforcerOptions());
    expect(casbin.newEnforcer).toHaveBeenCalled();
    expect(enforcer).toHaveProperty('args');
  });

  it('should throw if pg driver and no connection string', () => {
    vi.stubEnv('CASBIN_ENFORCER_MODEL_PATH', '');
    expect(getDefaultPGEnforcerOptions).toThrow(ConfigurationError);
  });

  it('should build a pg enforcer with connection string', async () => {
    vi.stubEnv('CASBIN_PG_CONNECTION_STRING', 'postgres://user:pass@localhost/db');
    const enforcer = await buildEnforcer('pg', getDefaultPGEnforcerOptions());
    expect(casbin.newEnforcer).toHaveBeenCalled();
    expect(enforcer).toHaveProperty('args');
  });

  it('should throw ConfigurationError for unknown driver', async () => {
    await expect(buildEnforcer('unknown' as any, getDefaultCSVEnforcerOptions())).rejects.toThrow(
      ConfigurationError,
    );
  });

  it('should throw ConfigurationError for invalid CSV options', async () => {
    const badOptions = { modelPath: 'foo' };
    // purposely missing policyPath
    // @ts-expect-error
    await expect(buildEnforcer('csv', badOptions)).rejects.toThrow(ConfigurationError);
  });

  it('should throw ConfigurationError for invalid PG options', async () => {
    // purposely missing client and tableName
    const badOptions = { modelPath: 'foo' };
    // @ts-expect-error
    await expect(buildEnforcer('pg', badOptions)).rejects.toThrow(ConfigurationError);
  });

  it('should cache enforcer instances for same driver/options', async () => {
    vi.stubEnv('CASBIN_ENFORCER_MODEL_PATH', 'model.conf');
    vi.stubEnv('CASBIN_ENFORCER_POLICY_PATH', 'policy.csv');
    const opts = getDefaultCSVEnforcerOptions();
    const e1 = await buildEnforcer('csv', opts);
    const e2 = await buildEnforcer('csv', opts);
    expect(e1).toBe(e2);
  });
});
describe('getDefaultEnforcerOptions', () => {
  const originalEnv = process.env.CASBIN_ENFORCER_MODEL_PATH;
  afterEach(() => {
    process.env.CASBIN_ENFORCER_MODEL_PATH = originalEnv;
  });

  it('should use env var if set', () => {
    process.env.CASBIN_ENFORCER_MODEL_PATH = 'custom-model.conf';
    const opts = getDefaultEnforcerOptions();
    expect(opts.modelPath.endsWith('custom-model.conf')).toBe(true);
  });

  it('should use default if env var not set', () => {
    process.env.CASBIN_ENFORCER_MODEL_PATH = '';
    const opts = getDefaultEnforcerOptions();
    expect(opts.modelPath.endsWith('model.conf')).toBe(true);
  });
});

describe('getDefaultCSVEnforcerOptions', () => {
  const originalEnv = process.env.CASBIN_ENFORCER_POLICY_PATH;
  afterEach(() => {
    process.env.CASBIN_ENFORCER_POLICY_PATH = originalEnv;
  });

  it('should use env var if set', () => {
    process.env.CASBIN_ENFORCER_POLICY_PATH = 'custom-policy.csv';
    const opts = getDefaultCSVEnforcerOptions();
    expect(opts.policyPath.endsWith('custom-policy.csv')).toBe(true);
  });

  it('should use default if env var not set', () => {
    process.env.CASBIN_ENFORCER_POLICY_PATH = '';
    const opts = getDefaultCSVEnforcerOptions();
    expect(opts.policyPath.endsWith('policy.csv')).toBe(true);
  });
});
