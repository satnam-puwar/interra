import type { INotificationQueueService, NotificationTransitionItem } from '@domain/interfaces';
import type { INotificationJobRepository, INotificationHistoryRepository } from '@domain/repositories';
import pino from 'pino';
import { getEnvironment } from '@infrastructure/config/environment';

const logger = pino({
  level: getEnvironment().logLevel,
  base: { service: 'notification-queue' },
});

export class NotificationQueueService implements INotificationQueueService {
  private readonly jobRepo: INotificationJobRepository;
  private readonly historyRepo: INotificationHistoryRepository;

  constructor(jobRepo: INotificationJobRepository, historyRepo: INotificationHistoryRepository) {
    this.jobRepo = jobRepo;
    this.historyRepo = historyRepo;
  }

  async enqueueTransitions(items: NotificationTransitionItem[]): Promise<{ attempted: number; enqueued: number }> {
    let enqueued = 0;
    let failed = 0;
    for (const item of items) {
      const userIdStr = item.userId.attributes.value;
      const incidentIdStr = item.incidentId.attributes.value;
      try {
        const alreadyDelivered = await this.historyRepo.exists(userIdStr, incidentIdStr);
        const alreadyQueued = await this.jobRepo.exists(userIdStr, incidentIdStr);
        const ok = !alreadyDelivered && !alreadyQueued;
        if (ok !== true) {
          continue;
        }
        // Minimal construction; repository will compute shardId deterministically
        const jobId = `${userIdStr}-${incidentIdStr}-${Date.now()}`;
        await this.jobRepo.createIdempotent({
          id: jobId,
          userId: userIdStr,
          incidentId: incidentIdStr,
          status: 'PENDING',
          shardId: -1,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
          metadata: { notificationType: item.notificationType },
        });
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
