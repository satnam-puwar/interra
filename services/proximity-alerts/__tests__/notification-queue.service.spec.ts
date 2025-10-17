import { describe, it, expect, vi } from 'vitest';
import {
  NotificationQueueService,
  type NotificationTransitionItem,
} from '../app/services/notification-queue.service.js';

describe('NotificationQueueService', () => {
  it('enqueues only items that should be enqueued', async () => {
    const cosmosService = {
      shouldEnqueue: vi
        .fn()
        .mockResolvedValueOnce(true)
        .mockResolvedValueOnce(false)
        .mockResolvedValueOnce(true),
      enqueueNotification: vi.fn().mockResolvedValue(undefined),
    };

    const svc = new NotificationQueueService(cosmosService);

    const items: NotificationTransitionItem[] = [
      { userId: 'u1', incidentId: 'i1', notificationType: 'ENTER' },
      { userId: 'u2', incidentId: 'i2', notificationType: 'EXIT' },
      { userId: 'u3', incidentId: 'i3', notificationType: 'ENTER' },
    ];

    const res = await svc.enqueueTransitions(items);

    expect(res).toEqual({ attempted: 3, enqueued: 2 });
    expect(cosmosService.shouldEnqueue).toHaveBeenCalledTimes(3);
    expect(cosmosService.enqueueNotification).toHaveBeenCalledTimes(2);
    expect(cosmosService.enqueueNotification).toHaveBeenNthCalledWith(1, 'u1', 'i1', 'ENTER');
    expect(cosmosService.enqueueNotification).toHaveBeenNthCalledWith(2, 'u3', 'i3', 'ENTER');
  });

  it('returns zero enqueued when none should be enqueued', async () => {
    const cosmosService = {
      shouldEnqueue: vi.fn().mockResolvedValue(false),
      enqueueNotification: vi.fn().mockResolvedValue(undefined),
    };

    const svc = new NotificationQueueService(cosmosService);

    const items: NotificationTransitionItem[] = [
      { userId: 'u1', incidentId: 'i1', notificationType: 'ENTER' },
    ];

    const res = await svc.enqueueTransitions(items);

    expect(res).toEqual({ attempted: 1, enqueued: 0 });
    expect(cosmosService.shouldEnqueue).toHaveBeenCalledTimes(1);
    expect(cosmosService.enqueueNotification).not.toHaveBeenCalled();
  });
});
