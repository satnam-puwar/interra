import { describe, it, expect, vi } from 'vitest';
import {
  NotificationQueueService,
  type NotificationTransitionItem,
} from './notification-queue.service.js';
import { UUID } from '@intterra/shared-domain/value-objects';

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
      {
        userId: new UUID('00000000-0000-4000-8000-000000000001'),
        incidentId: new UUID('11111111-1111-4111-8111-111111111111'),
        notificationType: 'ENTER',
      },
      {
        userId: new UUID('00000000-0000-4000-8000-000000000002'),
        incidentId: new UUID('22222222-2222-4222-8222-222222222222'),
        notificationType: 'EXIT',
      },
      {
        userId: new UUID('00000000-0000-4000-8000-000000000003'),
        incidentId: new UUID('33333333-3333-4333-8333-333333333333'),
        notificationType: 'ENTER',
      },
    ];

    const res = await svc.enqueueTransitions(items);

    expect(res).toEqual({ attempted: 3, enqueued: 2 });
    expect(cosmosService.shouldEnqueue).toHaveBeenCalledTimes(3);
    expect(cosmosService.enqueueNotification).toHaveBeenCalledTimes(2);
    expect(cosmosService.enqueueNotification).toHaveBeenNthCalledWith(
      1,
      '00000000-0000-4000-8000-000000000001',
      '11111111-1111-4111-8111-111111111111',
      'ENTER',
    );
    expect(cosmosService.enqueueNotification).toHaveBeenNthCalledWith(
      2,
      '00000000-0000-4000-8000-000000000003',
      '33333333-3333-4333-8333-333333333333',
      'ENTER',
    );
  });

  it('returns zero enqueued when none should be enqueued', async () => {
    const cosmosService = {
      shouldEnqueue: vi.fn().mockResolvedValue(false),
      enqueueNotification: vi.fn().mockResolvedValue(undefined),
    };

    const svc = new NotificationQueueService(cosmosService);

    const items: NotificationTransitionItem[] = [
      {
        userId: new UUID('00000000-0000-4000-8000-000000000001'),
        incidentId: new UUID('11111111-1111-4111-8111-111111111111'),
        notificationType: 'ENTER',
      },
    ];

    const res = await svc.enqueueTransitions(items);

    expect(res).toEqual({ attempted: 1, enqueued: 0 });
    expect(cosmosService.shouldEnqueue).toHaveBeenCalledTimes(1);
    expect(cosmosService.enqueueNotification).not.toHaveBeenCalled();
  });
});
