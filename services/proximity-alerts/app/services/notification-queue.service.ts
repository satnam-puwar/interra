import type {
  ICosmosService,
  INotificationQueueService,
  NotificationTransitionItem,
} from '@domain/interfaces';
import pino from 'pino';
import { getEnvironment } from '@infrastructure/config/environment';

const logger = pino({
  level: getEnvironment().logLevel,
  base: { service: 'notification-queue' },
});

export class NotificationQueueService implements INotificationQueueService {
  constructor(private readonly cosmosService: ICosmosService) {}

  async enqueueTransitions(
    items: NotificationTransitionItem[],
  ): Promise<{ attempted: number; enqueued: number }> {
    let enqueued = 0;
    let failed = 0;
    for (const item of items) {
      const userIdStr = item.userId.attributes.value;
      const incidentIdStr = item.incidentId.attributes.value;
      try {
        const ok = await this.cosmosService.shouldEnqueue(userIdStr, incidentIdStr);
        if (ok !== true) {
          continue;
        }
        await this.cosmosService.enqueueNotification(
          userIdStr,
          incidentIdStr,
          item.notificationType,
        );
        enqueued += 1;
      } catch (error) {
        failed += 1;
        logger.error(
          {
            userId: userIdStr,
            incidentId: incidentIdStr,
            notificationType: item.notificationType,
            error,
          },
          'Failed to enqueue notification transition',
        );
        // Mirror to console for tests and local visibility
        console.error('Failed to enqueue notification transition', {
          userId: userIdStr,
          incidentId: incidentIdStr,
          notificationType: item.notificationType,
          error,
        });
        // continue to next item
      }
    }
    if (failed > 0) {
      logger.warn(
        {
          attempted: items.length,
          enqueued,
          failed,
        },
        'Notification enqueue summary',
      );
      console.warn('Notification enqueue summary', {
        attempted: items.length,
        enqueued,
        failed,
      });
    }
    return { attempted: items.length, enqueued };
  }
}
