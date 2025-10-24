import type { ICosmosService, NotificationTransitionItem } from '@domain/interfaces';
import { UUID } from '@intterra/shared-domain/value-objects';
import { describe, expect, it, vi } from 'vitest';
import { NotificationQueueService } from './notification-queue.service';

describe('NotificationQueueService', () => {
  it('enqueues only items that should be enqueued', async () => {
    const cosmosService = {
      shouldEnqueue: vi
        .fn()
        .mockResolvedValueOnce(true)
        .mockResolvedValueOnce(false)
        .mockResolvedValueOnce(true),
      enqueueNotification: vi.fn().mockResolvedValue(undefined),
    } as unknown as ICosmosService;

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
    } as unknown as ICosmosService;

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

  it('logs error and continues when shouldEnqueue throws, then warns summary once', async () => {
    const cosmosService = {
      // First call throws, second resolves true
      shouldEnqueue: vi.fn().mockRejectedValueOnce(new Error('boom')).mockResolvedValueOnce(true),
      enqueueNotification: vi.fn().mockResolvedValue(undefined),
    } as unknown as ICosmosService;

    const svc = new NotificationQueueService(cosmosService);

    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const errSpy = vi.spyOn(console, 'error').mockImplementation(() => undefined);

    const items: NotificationTransitionItem[] = [
      {
        userId: new UUID('00000000-0000-4000-8000-000000000010'),
        incidentId: new UUID('11111111-1111-4111-8111-111111111110'),
        notificationType: 'ENTER',
      },
      {
        userId: new UUID('00000000-0000-4000-8000-000000000011'),
        incidentId: new UUID('22222222-2222-4222-8222-222222222221'),
        notificationType: 'EXIT',
      },
    ];

    const res = await svc.enqueueTransitions(items);

    expect(res).toEqual({ attempted: 2, enqueued: 1 });
    expect(cosmosService.shouldEnqueue).toHaveBeenCalledTimes(2);
    expect(cosmosService.enqueueNotification).toHaveBeenCalledTimes(1);

    // Error logged for the thrown first item
    expect(errSpy).toHaveBeenCalledTimes(1);
    expect(errSpy.mock.calls[0][0]).toBe('Failed to enqueue notification transition');

    // Summary warning logged once when there is at least one failure
    expect(warnSpy).toHaveBeenCalledTimes(1);
    expect(warnSpy.mock.calls[0][0]).toBe('Notification enqueue summary');
    expect(warnSpy.mock.calls[0][1]).toEqual(
      expect.objectContaining({ attempted: 2, enqueued: 1, failed: 1 }),
    );

    warnSpy.mockRestore();
    errSpy.mockRestore();
  });

  it('logs error and continues when enqueueNotification throws, then warns summary once', async () => {
    const cosmosService = {
      shouldEnqueue: vi.fn().mockResolvedValue(true),
      // Throw on the second enqueue attempt
      enqueueNotification: vi
        .fn()
        .mockResolvedValueOnce(undefined)
        .mockRejectedValueOnce(new Error('enqueue-fail')),
    } as unknown as ICosmosService;

    const svc = new NotificationQueueService(cosmosService);

    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const errSpy = vi.spyOn(console, 'error').mockImplementation(() => undefined);

    const items: NotificationTransitionItem[] = [
      {
        userId: new UUID('00000000-0000-4000-8000-000000000020'),
        incidentId: new UUID('11111111-1111-4111-8111-111111111120'),
        notificationType: 'ENTER',
      },
      {
        userId: new UUID('00000000-0000-4000-8000-000000000021'),
        incidentId: new UUID('22222222-2222-4222-8222-222222222222'),
        notificationType: 'EXIT',
      },
    ];

    const res = await svc.enqueueTransitions(items);

    expect(res).toEqual({ attempted: 2, enqueued: 1 });
    expect(cosmosService.shouldEnqueue).toHaveBeenCalledTimes(2);
    expect(cosmosService.enqueueNotification).toHaveBeenCalledTimes(2);

    expect(errSpy).toHaveBeenCalledTimes(1);
    expect(errSpy.mock.calls[0][0]).toBe('Failed to enqueue notification transition');

    expect(warnSpy).toHaveBeenCalledTimes(1);
    expect(warnSpy.mock.calls[0][0]).toBe('Notification enqueue summary');
    expect(warnSpy.mock.calls[0][1]).toEqual(
      expect.objectContaining({ attempted: 2, enqueued: 1, failed: 1 }),
    );

    warnSpy.mockRestore();
    errSpy.mockRestore();
  });
});
