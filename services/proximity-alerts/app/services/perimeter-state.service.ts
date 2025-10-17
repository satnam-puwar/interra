import type {
  IUserPerimeterStateRepository,
  UserPerimeterState,
  Incident,
} from '../../domain/interfaces/index.js';
import type { RedisService } from './redis.service.js';
import type { PerimeterTransition, PerimeterNotificationType } from '../../domain/types/events.js';

export class PerimeterStateService {
  private readonly reminderIntervalMs: number;

  constructor(
    private readonly redisService: RedisService,
    private readonly userPerimeterStateRepository: IUserPerimeterStateRepository,
  ) {
    this.reminderIntervalMs = parseInt(
      process.env.PERIMETER_REMINDER_INTERVAL_MS ?? '1800000', // 30 minutes default
    );
  }

  async checkPerimeterTransition(
    userId: string,
    incidents: Array<{ incident: Incident; distanceMeters: number }>,
  ): Promise<PerimeterTransition[]> {
    const transitions: PerimeterTransition[] = [];

    for (const { incident, distanceMeters } of incidents) {
      const incidentIdStr =
        typeof (incident.incidentId as unknown) === 'string'
          ? (incident.incidentId as unknown as string)
          : (incident.incidentId as unknown as { attributes?: { value?: string } })?.attributes
              ?.value ?? String(incident.incidentId as unknown as string);
      const isCurrentlyInside = distanceMeters <= incident.radiusMeters;

      // Get previous state from Redis (fast) or PostgreSQL (fallback)
  const previousState = await this.getPreviousState(userId, incidentIdStr);

      const transitionType = PerimeterStateService.determineTransitionType(
        previousState?.isInside ?? false,
        isCurrentlyInside,
      );

      const shouldNotify = await this.shouldSendNotification(
        userId,
        incidentIdStr,
        transitionType,
      );

      const notificationType = shouldNotify
        ? PerimeterStateService.getNotificationType(transitionType)
        : undefined;

      const transition: PerimeterTransition = {
        userId,
        incidentId: incidentIdStr,
        transitionType,
        shouldNotify,
        distanceMeters,
        notificationType,
      };

      transitions.push(transition);

      // Update state in both PostgreSQL and Redis
      await this.updatePerimeterState(
        userId,
        incidentIdStr,
        isCurrentlyInside,
        distanceMeters,
        transitionType === 'entry',
      );
    }

    return transitions;
  }

  async updatePerimeterState(
    userId: string,
    incidentId: string,
    isInside: boolean,
    distanceMeters: number,
    isEntry: boolean = false,
  ): Promise<void> {
    const now = new Date();

    // Get current state to determine what to update
    const currentState = await this.userPerimeterStateRepository.getState(userId, incidentId);

    const updateData: Partial<UserPerimeterState> = {
      userId,
      incidentId,
      isInside,
      distanceMeters,
      enteredAt: isEntry ? now : (currentState?.enteredAt ?? null),
      lastNotifiedAt: isEntry ? now : (currentState?.lastNotifiedAt ?? null),
      notificationCount: isEntry
        ? (currentState?.notificationCount ?? 0) + 1
        : (currentState?.notificationCount ?? 0),
    };

    // Update PostgreSQL (source of truth)
    await this.userPerimeterStateRepository.upsertState(updateData);

    // Update Redis cache
    await this.updateRedisCache(userId, incidentId, updateData);
  }

  async shouldSendReminder(userId: string, incidentId: string): Promise<boolean> {
    const state = await this.getPreviousState(userId, incidentId);

    if (!state || !state.isInside || !state.lastNotifiedAt) {
      return false;
    }

    const timeSinceLastNotification = Date.now() - state.lastNotifiedAt.getTime();
    return timeSinceLastNotification >= this.reminderIntervalMs;
  }

  private async getPreviousState(
    userId: string,
    incidentId: string,
  ): Promise<UserPerimeterState | null> {
    // Try Redis first (fast)
    const redisKey = `user:perimeter:${userId}:${incidentId}`;
    const cachedState = await this.redisService.hGetAll(redisKey);

    if (Object.keys(cachedState).length > 0) {
      return PerimeterStateService.parseRedisState(cachedState);
    }

    // Fallback to PostgreSQL
    const dbState = await this.userPerimeterStateRepository.getState(userId, incidentId);

    // Cache in Redis for future reads
    if (dbState) {
      await this.updateRedisCache(userId, incidentId, dbState);
    }

    return dbState;
  }

  private async updateRedisCache(
    userId: string,
    incidentId: string,
    state: Partial<UserPerimeterState>,
  ): Promise<void> {
    const redisKey = `user:perimeter:${userId}:${incidentId}`;

    if (state.isInside !== undefined) {
      await this.redisService.hSet(redisKey, 'isInside', state.isInside.toString());
    }
    if (state.distanceMeters !== undefined) {
      await this.redisService.hSet(
        redisKey,
        'distanceMeters',
        state.distanceMeters?.toString() ?? '',
      );
    }
    if (state.enteredAt !== undefined) {
      await this.redisService.hSet(redisKey, 'enteredAt', state.enteredAt?.toISOString() ?? '');
    }
    if (state.lastNotifiedAt !== undefined) {
      await this.redisService.hSet(
        redisKey,
        'lastNotifiedAt',
        state.lastNotifiedAt?.toISOString() ?? '',
      );
    }
    if (state.notificationCount !== undefined) {
      await this.redisService.hSet(
        redisKey,
        'notificationCount',
        state.notificationCount.toString(),
      );
    }

    await this.redisService.client.expire(redisKey, 604800); // 7 days TTL
  }

  private static parseRedisState(cachedData: Record<string, string>): UserPerimeterState {
    return {
      userId: '', // Will be set by caller
      incidentId: '', // Will be set by caller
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
    userId: string,
    incidentId: string,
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
