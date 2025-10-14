"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.PerimeterStateService = void 0;
class PerimeterStateService {
    redisService;
    userPerimeterStateRepository;
    reminderIntervalMs;
    constructor(redisService, userPerimeterStateRepository) {
        this.redisService = redisService;
        this.userPerimeterStateRepository = userPerimeterStateRepository;
        this.reminderIntervalMs = parseInt(process.env.PERIMETER_REMINDER_INTERVAL_MS ?? '1800000' // 30 minutes default
        );
    }
    async checkPerimeterTransition(userId, incidents) {
        const transitions = [];
        for (const { incident, distanceMeters } of incidents) {
            const isCurrentlyInside = distanceMeters <= incident.radiusMeters;
            // Get previous state from Redis (fast) or PostgreSQL (fallback)
            const previousState = await this.getPreviousState(userId, incident.incidentId);
            const transitionType = this.determineTransitionType(previousState?.isInside ?? false, isCurrentlyInside);
            const shouldNotify = await this.shouldSendNotification(userId, incident.incidentId, transitionType);
            const notificationType = this.getNotificationType(transitionType);
            const transition = {
                userId,
                incidentId: incident.incidentId,
                transitionType,
                shouldNotify,
                distanceMeters,
            };
            if (notificationType) {
                transition.notificationType = notificationType;
            }
            transitions.push(transition);
            // Update state in both PostgreSQL and Redis
            await this.updatePerimeterState(userId, incident.incidentId, isCurrentlyInside, distanceMeters, transitionType === 'entry');
        }
        return transitions;
    }
    async updatePerimeterState(userId, incidentId, isInside, distanceMeters, isEntry = false) {
        const now = new Date();
        // Get current state to determine what to update
        const currentState = await this.userPerimeterStateRepository.getState(userId, incidentId);
        const updateData = {
            userId,
            incidentId,
            isInside,
            distanceMeters,
            enteredAt: isEntry ? now : (currentState?.enteredAt ?? null),
            lastNotifiedAt: isEntry ? now : (currentState?.lastNotifiedAt ?? null),
            notificationCount: isEntry
                ? (currentState?.notificationCount ?? 0) + 1
                : currentState?.notificationCount ?? 0,
        };
        // Update PostgreSQL (source of truth)
        await this.userPerimeterStateRepository.upsertState(updateData);
        // Update Redis cache
        await this.updateRedisCache(userId, incidentId, updateData);
    }
    async shouldSendReminder(userId, incidentId) {
        const state = await this.getPreviousState(userId, incidentId);
        if (!state || !state.isInside || !state.lastNotifiedAt) {
            return false;
        }
        const timeSinceLastNotification = Date.now() - state.lastNotifiedAt.getTime();
        return timeSinceLastNotification >= this.reminderIntervalMs;
    }
    async getPreviousState(userId, incidentId) {
        // Try Redis first (fast)
        const redisKey = `user:perimeter:${userId}:${incidentId}`;
        const cachedState = await this.redisService.hGetAll(redisKey);
        if (Object.keys(cachedState).length > 0) {
            return this.parseRedisState(cachedState);
        }
        // Fallback to PostgreSQL
        const dbState = await this.userPerimeterStateRepository.getState(userId, incidentId);
        // Cache in Redis for future reads
        if (dbState) {
            await this.updateRedisCache(userId, incidentId, dbState);
        }
        return dbState;
    }
    async updateRedisCache(userId, incidentId, state) {
        const redisKey = `user:perimeter:${userId}:${incidentId}`;
        if (state.isInside !== undefined) {
            await this.redisService.hSet(redisKey, 'isInside', state.isInside.toString());
        }
        if (state.distanceMeters !== undefined) {
            await this.redisService.hSet(redisKey, 'distanceMeters', state.distanceMeters?.toString() ?? '');
        }
        if (state.enteredAt !== undefined) {
            await this.redisService.hSet(redisKey, 'enteredAt', state.enteredAt?.toISOString() ?? '');
        }
        if (state.lastNotifiedAt !== undefined) {
            await this.redisService.hSet(redisKey, 'lastNotifiedAt', state.lastNotifiedAt?.toISOString() ?? '');
        }
        if (state.notificationCount !== undefined) {
            await this.redisService.hSet(redisKey, 'notificationCount', state.notificationCount.toString());
        }
        await this.redisService.client.expire(redisKey, 604800); // 7 days TTL
    }
    parseRedisState(cachedData) {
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
    determineTransitionType(wasInside, isCurrentlyInside) {
        if (!wasInside && isCurrentlyInside)
            return 'entry';
        if (wasInside && !isCurrentlyInside)
            return 'exit';
        if (wasInside && isCurrentlyInside)
            return 'stay_inside';
        return 'stay_outside';
    }
    async shouldSendNotification(userId, incidentId, transitionType) {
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
    getNotificationType(transitionType) {
        if (transitionType === 'entry')
            return 'entry';
        if (transitionType === 'stay_inside')
            return 'reminder_inside';
        return undefined;
    }
}
exports.PerimeterStateService = PerimeterStateService;
