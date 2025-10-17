import type { UUID } from '@intterra/shared-domain/value-objects';

export interface NotificationTransitionItem {
  userId: UUID;
  incidentId: string;
  notificationType: string;
}

export class NotificationQueueService {
  constructor(
    private readonly cosmosService: {
      shouldEnqueue: (userId: string, incidentId: string) => Promise<boolean>;
      enqueueNotification: (
        userId: string,
        incidentId: string,
        notificationType: string,
      ) => Promise<void>;
    },
  ) {}

  async enqueueTransitions(
    items: NotificationTransitionItem[],
  ): Promise<{ attempted: number; enqueued: number }> {
    let enqueued = 0;
    for (const item of items) {
      const userIdStr =
        (item.userId as unknown as { attributes?: { value?: string } })?.attributes?.value ??
        String(item.userId as unknown as string);
      const ok = await this.cosmosService.shouldEnqueue(userIdStr, item.incidentId);
      if (!ok) {
        continue;
      }
      await this.cosmosService.enqueueNotification(userIdStr, item.incidentId, item.notificationType);
      enqueued += 1;
    }
    return { attempted: items.length, enqueued };
  }
}
