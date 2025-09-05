import { describe, it, expect, vi, beforeEach } from 'vitest';
import { addWatcherToEnforcer, buildRedisWatcher } from './build-watcher';
import { ConfigurationError } from '@intterra/errors';
import { RedisWatcher } from '@casbin/redis-watcher';

// Mocks
describe('addWatcherToEnforcer', () => {
  let enforcer: any;
  let watcher: any;

  beforeEach(() => {
    enforcer = { setWatcher: vi.fn(), loadPolicy: vi.fn() };
    watcher = { setUpdateCallback: vi.fn() };
  });

  it('should throw if watcher is undefined', () => {
    expect(() => addWatcherToEnforcer(enforcer, undefined as any)).toThrow(ConfigurationError);
  });

  it('should set watcher and default callback', () => {
    addWatcherToEnforcer(enforcer, watcher);
    expect(enforcer.setWatcher).toHaveBeenCalledWith(watcher);
    expect(watcher.setUpdateCallback).toHaveBeenCalled();
  });

  it('should use custom loadPolicyCallback', async () => {
    const cb = vi.fn();
    addWatcherToEnforcer(enforcer, watcher, cb);
    expect(watcher.setUpdateCallback).toHaveBeenCalled();
    // Simulate update callback
    const [call] = watcher.setUpdateCallback.mock.calls[0] as [() => Promise<void>];
    await call();
    expect(cb).toHaveBeenCalledWith(enforcer);
  });
});

describe('buildRedisWatcher', () => {
  it('should throw if redisUrl is not provided', async () => {
    await expect(buildRedisWatcher(undefined)).rejects.toThrow(ConfigurationError);
    await expect(buildRedisWatcher('')).rejects.toThrow(ConfigurationError);
  });

  it('should call RedisWatcher.newWatcher with url', async () => {
    const mockWatcher = { setUpdateCallback: vi.fn() };
    const newWatcher = vi.fn().mockResolvedValue(mockWatcher);
    // Patch the RedisWatcher static method
    const orig = RedisWatcher.newWatcher;
    RedisWatcher.newWatcher = newWatcher;
    const url = 'redis://localhost:6379';
    const watcher = await buildRedisWatcher(url);
    expect(newWatcher).toHaveBeenCalledWith(url);
    expect(watcher).toBe(mockWatcher);
    // Restore
    RedisWatcher.newWatcher = orig;
  });
});
