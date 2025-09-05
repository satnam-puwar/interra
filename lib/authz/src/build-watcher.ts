import { RedisWatcher } from '@casbin/redis-watcher';
import { ConfigurationError } from '@intterra/errors';
import type { Enforcer, Watcher } from 'casbin';

/**
 * Adds a watcher to the provided enforcer and sets up a callback to reload policies when changes are detected.
 *
 * @param enforcer - The Enforcer instance to which the watcher will be attached.
 * @param watcher - The Watcher instance responsible for monitoring policy changes.
 * @param loadPolicyCallback - Optional. A callback function to execute when a policy change is detected.
 *   If not provided, a default callback will reload the policy and log the process.
 * @throws {ConfigurationError} If the watcher is undefined or null.
 */
export function addWatcherToEnforcer(
  enforcer: Enforcer,
  watcher: Watcher,
  loadPolicyCallback?: (e: Enforcer) => Promise<void>,
): void {
  if (watcher === undefined || watcher === null) {
    throw new ConfigurationError('watcher is required');
  }

  enforcer.setWatcher(watcher);

  // override the default policy load callback to include custom logging
  loadPolicyCallback ??= async (e: Enforcer): Promise<void> => {
    console.log('Policy change detected, reloading policies');
    await e.loadPolicy();
    console.log('policy reload completed');
  };

  watcher.setUpdateCallback(async () => {
    await loadPolicyCallback!(enforcer);
  });
}

/**
 * Creates and returns a new instance of `RedisWatcher` using the provided Redis URL.
 *
 * @param redisUrl - The Redis connection URL. Must be a non-empty string.
 * @returns A promise that resolves to a `RedisWatcher` instance.
 * @throws {ConfigurationError} If the `redisUrl` is not a valid non-empty string.
 */
export async function buildRedisWatcher(redisUrl?: string): Promise<RedisWatcher> {
  if (typeof redisUrl !== 'string' || redisUrl.trim() === '') {
    throw new ConfigurationError('redisUrl is required');
  }

  return await RedisWatcher.newWatcher(redisUrl);
}
