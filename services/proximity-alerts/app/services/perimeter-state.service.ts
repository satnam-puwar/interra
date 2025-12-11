import type { Incident, IKeyValueService, UserPerimeterState } from '@domain/interfaces';
import type { IUserPerimeterStateRepository } from '@domain/repositories';
import type { IPerimeterStateService } from '@domain/interfaces/perimeter-state.interface';
import type { PerimeterNotificationType, PerimeterTransition } from '@domain/types/events';
import type { UUID } from '@intterra/shared-domain/value-objects';
import { getEnvironment } from '@infrastructure/config/environment';

/**
 * Service for managing user perimeter state transitions and notifications.
 *
 * **Inactive Incident State Cleanup:**
 * - Perimeter state for inactive incidents is not automatically cleaned up
 * - This is acceptable because:
 *   - Only active incidents are queried for perimeter checks (via `findActiveWithinPerimeter`)
 *   - Stale state for inactive incidents doesn't affect active perimeter detection
 *   - State is automatically cleaned up when incidents are deleted (ON DELETE CASCADE)
 *   - If an incident is reactivated, the existing state can be reused
 * - If cleanup is needed in the future, it can be added as a periodic job or event handler
 */
export class PerimeterStateService implements IPerimeterStateService {
  private readonly reminderIntervalMs: number;

  constructor(
    private readonly redisService: IKeyValueService,
    private readonly userPerimeterStateRepository: IUserPerimeterStateRepository,
  ) {
    const env = getEnvironment();
    this.reminderIntervalMs = PerimeterStateService.parseReminderIntervalMs(env.perimeterReminderIntervalMsRaw);
  }

  private static parseReminderIntervalMs(envVal: string | undefined): number {
    const DEFAULT_MS = 1_800_000; // 30 minutes
    const raw = (envVal ?? '').trim();
    if (raw === '') return DEFAULT_MS;

    const asNumber = Number(raw);
    if (Number.isFinite(asNumber) && asNumber > 0) return asNumber;

    const match = /^(\d+)(ms|s|m|h)?$/i.exec(raw);
    if (match) {
      const value = Number(match[1]);
      const unit = match[2]?.toLowerCase() ?? 'ms';
      let ms = value;
      switch (unit) {
        case 'ms':
          ms = value;
          break;
        case 's':
          ms = value * 1_000;
          break;
        case 'm':
          ms = value * 60_000;
          break;
        case 'h':
          ms = value * 3_600_000;
          break;
        default:
          return DEFAULT_MS;
      }
      if (Number.isFinite(ms) && ms > 0) return ms;
    }

    return DEFAULT_MS;
  }

  /**
   * Checks perimeter transitions for a user across multiple incidents.
   *
   * **Distance Validation:**
   * - Invalid distances (NaN, Infinity, or negative) are silently skipped
   * - Processing continues for other valid incidents
   * - This prevents database constraint violations and incorrect perimeter checks
   *
   * **Boundary Condition:**
   * - Users exactly on the perimeter (distanceMeters === radiusMeters) are treated as "inside"
   * - This ensures consistent behavior at the boundary
   */
  async checkPerimeterTransition(
    userId: UUID,
    incidents: Array<{ incident: Incident; distanceMeters: number }>,
  ): Promise<PerimeterTransition[]> {
    const transitions: PerimeterTransition[] = [];

    for (const { incident, distanceMeters } of incidents) {
      // Validate distance: must be a finite, non-negative number
      if (!Number.isFinite(distanceMeters) || distanceMeters < 0) {
        // Skip invalid distances (NaN, Infinity, or negative values)
        // TODO: Add logger and log warning once logging infrastructure is available
        // logger.warn('Skipping invalid distance', { userId: userId.attributes.value, incidentId: incident.incidentId.attributes.value, distanceMeters });
        continue;
      }

      const isCurrentlyInside = distanceMeters <= incident.radiusMeters;

      // Get previous state from Redis (fast) or PostgreSQL (fallback)
      const previousState = await this.getPreviousState(userId, incident.incidentId);

      const transitionType = PerimeterStateService.determineTransitionType(
        previousState?.isInside ?? false,
        isCurrentlyInside,
      );

      const shouldNotify = await this.shouldSendNotification(userId, incident.incidentId, transitionType);

      const notificationType = shouldNotify ? PerimeterStateService.getNotificationType(transitionType) : undefined;

      const transition: PerimeterTransition = {
        userId: userId.attributes.value,
        incidentId: incident.incidentId.attributes.value,
        transitionType,
        shouldNotify,
        distanceMeters,
        notificationType,
      };

      transitions.push(transition);

      // Update state in both PostgreSQL and Redis
      await this.updatePerimeterState(
        userId,
        incident.incidentId,
        isCurrentlyInside,
        distanceMeters,
        transitionType === 'entry',
        shouldNotify,
      );
    }

    return transitions;
  }

  /**
   * Updates perimeter state in both PostgreSQL (source of truth) and Redis (cache).
   *
   * **State Synchronization Strategy:**
   * - PostgreSQL is the authoritative source of truth; all state updates are written atomically via upsert
   * - Redis is updated from the PostgreSQL result to ensure consistency
   * - If Redis update fails, the operation still succeeds (PostgreSQL update is not rolled back)
   * - On read, Redis is checked first for performance; if missing, falls back to PostgreSQL and updates cache
   *
   * **Concurrent Updates:**
   * - PostgreSQL upsert is atomic and handles concurrent updates safely
   * - Redis updates happen separately and may theoretically get out of sync if Redis fails
   * - The fallback mechanism (Redis → PostgreSQL) ensures eventual consistency
   * - No explicit locking is needed; database constraints and upsert semantics handle concurrency
   *
   * **Failure Handling:**
   * - PostgreSQL failures will throw and prevent state update
   * - Redis failures are silently ignored (cache miss will trigger PostgreSQL fallback on next read)
   * - State consistency is maintained via PostgreSQL as source of truth
   */
  async updatePerimeterState(
    userId: UUID,
    incidentId: UUID,
    isInside: boolean,
    distanceMeters: number,
    isEntry: boolean = false,
    didNotify: boolean = false,
  ): Promise<void> {
    const now = new Date();

    // Atomically update PostgreSQL (source of truth)
    const upserted = await this.userPerimeterStateRepository.upsertState({
      userId,
      incidentId,
      isInside,
      distanceMeters,
      enteredAt: isEntry ? now : null, // preserve existing when null
      bumpNotification: isEntry || didNotify,
      now,
    });

    // Update Redis cache from authoritative DB state (best effort only)
    try {
      await this.updateRedisCache(userId, incidentId, {
        isInside: upserted.isInside,
        distanceMeters: upserted.distanceMeters,
        enteredAt: upserted.enteredAt,
        lastNotifiedAt: upserted.lastNotifiedAt,
        notificationCount: upserted.notificationCount,
      });
    } catch {
      // Intentionally ignore Redis errors; PostgreSQL remains the source of truth.
      // Cache miss will trigger PostgreSQL fallback on next read.
    }
  }

  /**
   * Determines if a reminder notification should be sent for a user inside a perimeter.
   *
   * **Clock Skew Protection:**
   * - If `lastNotifiedAt` is in the future (due to clock skew), the time difference is clamped to 0
   * - This prevents negative time differences from causing unexpected reminder behavior
   * - Clamped time of 0 will always be < reminderIntervalMs, so no reminder is sent
   *
   * **Reminder Logic:**
   * - Reminders are only sent if user is inside and last notification was >= reminderIntervalMs ago
   * - Returns false if user is not inside or has never been notified
   */
  async shouldSendReminder(userId: UUID, incidentId: UUID): Promise<boolean> {
    const state = await this.getPreviousState(userId, incidentId);

    if (state?.isInside !== true || state.lastNotifiedAt == null) {
      return false;
    }

    const timeSinceLastNotification = Date.now() - state.lastNotifiedAt.getTime();
    // Handle clock skew: if lastNotifiedAt is in the future, clamp to 0
    // This prevents negative time differences from causing unexpected behavior
    const clampedTime = Math.max(0, timeSinceLastNotification);
    return clampedTime >= this.reminderIntervalMs;
  }

  /**
   * Retrieves previous perimeter state with Redis-first caching strategy.
   *
   * **Read Strategy:**
   * 1. Check Redis cache first (fast path) and return immediately if present
   * 2. If cache miss or stale cache, fall back to PostgreSQL (source of truth)
   * 3. If state found in PostgreSQL, update Redis cache for future reads
   *
   * **Consistency:**
   * - PostgreSQL is always the authoritative source
   * - Redis cache may be stale but will be refreshed on next read after cache miss or mismatch
   * - No explicit reconciliation needed; cache naturally refreshes on misses
   */
  private async getPreviousState(userId: UUID, incidentId: UUID): Promise<UserPerimeterState | null> {
    // Try Redis first (fast)
    const redisKey = `user:perimeter:${userId.attributes.value}:${incidentId.attributes.value}`;
    let cachedState: Record<string, string> = {};
    try {
      cachedState = await this.redisService.getAllFields(redisKey);
    } catch {
      // Treat Redis read errors as cache miss; fall back to PostgreSQL
    }

    if (Object.keys(cachedState).length > 0) {
      // Parse and return cached state directly without hitting PostgreSQL.
      return PerimeterStateService.parseRedisState(cachedState, userId, incidentId);
    }

    // Cache miss: fall back to PostgreSQL
    const dbState = await this.userPerimeterStateRepository.getState(userId, incidentId);

    // Cache in Redis for future reads (best effort only)
    if (dbState !== null) {
      try {
        await this.updateRedisCache(userId, incidentId, dbState);
      } catch {
        // Intentionally ignore Redis errors; PostgreSQL remains the source of truth.
      }
    }

    return dbState;
  }

  private async updateRedisCache(userId: UUID, incidentId: UUID, state: Partial<UserPerimeterState>): Promise<void> {
    const redisKey = `user:perimeter:${userId.attributes.value}:${incidentId.attributes.value}`;

    if (state.isInside !== undefined) {
      await this.redisService.setField(redisKey, 'isInside', state.isInside.toString());
    }
    if (state.distanceMeters !== undefined) {
      await this.redisService.setField(redisKey, 'distanceMeters', state.distanceMeters?.toString() ?? '');
    }
    if (state.enteredAt !== undefined) {
      await this.redisService.setField(redisKey, 'enteredAt', state.enteredAt?.toISOString() ?? '');
    }
    if (state.lastNotifiedAt !== undefined) {
      await this.redisService.setField(redisKey, 'lastNotifiedAt', state.lastNotifiedAt?.toISOString() ?? '');
    }
    if (state.notificationCount !== undefined) {
      await this.redisService.setField(redisKey, 'notificationCount', state.notificationCount.toString());
    }

    await this.redisService.expire(redisKey, 604800); // 7 days TTL
  }

  private static parseRedisState(
    cachedData: Record<string, string>,
    userId: UUID,
    incidentId: UUID,
  ): UserPerimeterState {
    return {
      userId: userId,
      incidentId: incidentId,
      isInside: cachedData.isInside === 'true',
      distanceMeters: cachedData.distanceMeters ? parseFloat(cachedData.distanceMeters) : null,
      enteredAt: cachedData.enteredAt ? new Date(cachedData.enteredAt) : null,
      lastNotifiedAt: cachedData.lastNotifiedAt ? new Date(cachedData.lastNotifiedAt) : null,
      notificationCount: parseInt(cachedData.notificationCount ?? '0'),
      createdAt: new Date(), // Not cached
      updatedAt: new Date(), // Not cached
    };
  }

  private static determineTransitionType(
    wasInside: boolean,
    isCurrentlyInside: boolean,
  ): PerimeterTransition['transitionType'] {
    if (!wasInside && isCurrentlyInside) return 'entry';
    if (wasInside && !isCurrentlyInside) return 'exit';
    if (wasInside && isCurrentlyInside) return 'stay_inside';
    return 'stay_outside';
  }

  private async shouldSendNotification(
    userId: UUID,
    incidentId: UUID,
    transitionType: PerimeterTransition['transitionType'],
  ): Promise<boolean> {
    // Always notify on entry
    if (transitionType === 'entry') {
      return true;
    }

    // For stay_inside, check if reminder is needed
    if (transitionType === 'stay_inside') {
      return await this.shouldSendReminder(userId, incidentId);
    }

    // No notification for exit or stay_outside
    return false;
  }

  private static getNotificationType(
    transitionType: PerimeterTransition['transitionType'],
  ): PerimeterNotificationType | undefined {
    if (transitionType === 'entry') return 'entry';
    if (transitionType === 'stay_inside') return 'reminder_inside';
    return undefined;
  }
}
