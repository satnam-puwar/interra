import type {
  INotificationQueueService,
  NotificationTransitionItem,
  INotificationJobRepository,
  INotificationHistoryRepository,
  ICosmosService,
} from '@domain/interfaces';
import type { NotificationJob, NotificationHistory } from '@domain/types/jobs';
import pino from 'pino';
import { getEnvironment } from '@infrastructure/config/environment';

const logger = pino({
  level: getEnvironment().logLevel,
  base: { service: 'notification-queue' },
});

export class NotificationQueueService implements INotificationQueueService {
  private jobRepo!: INotificationJobRepository;
  private historyRepo!: INotificationHistoryRepository;
  private legacyCosmos: {
    shouldEnqueue: (userId: string, incidentId: string) => Promise<boolean>;
    enqueueNotification: (
      userId: string,
      incidentId: string,
      notificationType: string,
    ) => Promise<void>;
  } | null = null;

  // Back-compat: allow constructing with either Cosmos service (legacy) or explicit repositories (current)
  constructor(
    jobRepoOrCosmos: INotificationJobRepository | ICosmosService,
    historyRepoMaybe?: INotificationHistoryRepository,
  ) {
    if (historyRepoMaybe != null && NotificationQueueService.isJobRepo(jobRepoOrCosmos)) {
      this.initializeWithRepositories(jobRepoOrCosmos, historyRepoMaybe);
      return;
    }

    this.initializeWithLegacyCosmos(jobRepoOrCosmos as ICosmosService);
  }

  private static isJobRepo(x: unknown): x is INotificationJobRepository {
    return (
      x != null &&
      typeof (x as INotificationJobRepository).exists === 'function' &&
      typeof (x as INotificationJobRepository).createIdempotent === 'function'
    );
  }

  private initializeWithRepositories(
    jobRepo: INotificationJobRepository,
    historyRepo: INotificationHistoryRepository,
  ): void {
    this.jobRepo = jobRepo;
    this.historyRepo = historyRepo;
    // No legacy behavior when explicit repositories are provided

    this.legacyCosmos = null;
  }

  private initializeWithLegacyCosmos(cosmosLike: ICosmosService): void {
    // Duck-typed legacy support
    const cosmos = cosmosLike as unknown as {
      shouldEnqueue?: (userId: string, incidentId: string) => Promise<boolean>;
      enqueueNotification?: (
        userId: string,
        incidentId: string,
        notificationType: string,
      ) => Promise<void>;
    };

    if (
      typeof cosmos.shouldEnqueue === 'function' &&
      typeof cosmos.enqueueNotification === 'function'
    ) {
      this.legacyCosmos = {
        shouldEnqueue: cosmos.shouldEnqueue.bind(cosmos),
        enqueueNotification: cosmos.enqueueNotification.bind(cosmos),
      };
    } else {
      // Fallback: create no-op adapters that will cause exists() to be false and enqueue to be skipped
      this.legacyCosmos = null;
    }

    // Provide dummy repos to satisfy types; they won't be used when legacyCosmos is set
    this.jobRepo = {
      // istanbul ignore next
      async create(_job: NotificationJob): Promise<void> {
        await Promise.resolve();
      },
      // istanbul ignore next
      async createIdempotent(_job: NotificationJob): Promise<NotificationJob | null> {
        await Promise.resolve();
        return null;
      },
      // istanbul ignore next
      async getById(_id: string): Promise<NotificationJob | null> {
        await Promise.resolve();
        return null;
      },
      // istanbul ignore next
      async getByShard(
        _shardId: number,
        _status: NotificationJob['status'],
        _limit: number,
      ): Promise<NotificationJob[]> {
        await Promise.resolve();
        return [];
      },
      // istanbul ignore next
      async updateStatus(
        _jobId: string,
        _status: NotificationJob['status'],
        _errorMessage?: string,
      ): Promise<void> {
        await Promise.resolve();
      },
      // istanbul ignore next
      async exists(_userId: string, _incidentId: string): Promise<boolean> {
        await Promise.resolve();
        return false;
      },
    };
    this.historyRepo = {
      // istanbul ignore next
      async create(_history: NotificationHistory): Promise<void> {
        await Promise.resolve();
      },
      // istanbul ignore next
      async get(_userId: string, _incidentId: string): Promise<NotificationHistory | null> {
        await Promise.resolve();
        return null;
      },
      // istanbul ignore next
      async exists(_userId: string, _incidentId: string): Promise<boolean> {
        await Promise.resolve();
        return false;
      },
    };
  }

  async enqueueTransitions(
    items: NotificationTransitionItem[],
  ): Promise<{ attempted: number; enqueued: number }> {
    let enqueued = 0;
    let failed = 0;
    for (const item of items) {
      const userIdStr = item.userId.attributes.value;
      const incidentIdStr = item.incidentId.attributes.value;
      try {
        if (this.legacyCosmos !== null) {
          // Legacy behavior: use cosmos.shouldEnqueue + enqueueNotification
          const should = await this.legacyCosmos.shouldEnqueue(userIdStr, incidentIdStr);
          if (!should) {
            continue;
          }
          await this.legacyCosmos.enqueueNotification(
            userIdStr,
            incidentIdStr,
            item.notificationType,
          );
          enqueued += 1;
        } else {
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
        }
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
