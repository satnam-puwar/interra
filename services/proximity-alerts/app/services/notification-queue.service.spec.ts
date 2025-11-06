import type { NotificationTransitionItem } from '@domain/interfaces';
import { UUID } from '@intterra/shared-domain/value-objects';
import { describe, expect, it, vi } from 'vitest';
import { NotificationQueueService } from './notification-queue.service';

describe('NotificationQueueService', () => {
  it('enqueues only items that should be enqueued', async () => {
    const jobRepo = {
      exists: vi.fn().mockResolvedValueOnce(false).mockResolvedValueOnce(true).mockResolvedValueOnce(false),
      createIdempotent: vi.fn().mockResolvedValue({ id: 'job-x' }),
      getById: vi.fn(),
      updateStatus: vi.fn(),
      getByShard: vi.fn(),
      create: vi.fn(),
    } as any;
    const historyRepo = {
      exists: vi.fn().mockResolvedValue(false),
    } as any;

    const svc = new NotificationQueueService(jobRepo, historyRepo);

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
    expect(historyRepo.exists).toHaveBeenCalledTimes(3);
    expect(jobRepo.exists).toHaveBeenCalledTimes(3);
    expect(jobRepo.createIdempotent).toHaveBeenCalledTimes(2);
  });

  it('returns zero enqueued when none should be enqueued', async () => {
    const jobRepo = {
      exists: vi.fn().mockResolvedValue(true),
      createIdempotent: vi.fn(),
    } as any;
    const historyRepo = {
      exists: vi.fn().mockResolvedValue(true),
    } as any;

    const svc = new NotificationQueueService(jobRepo, historyRepo);

    const items: NotificationTransitionItem[] = [
      {
        userId: new UUID('00000000-0000-4000-8000-000000000001'),
        incidentId: new UUID('11111111-1111-4111-8111-111111111111'),
        notificationType: 'ENTER',
      },
    ];

    const res = await svc.enqueueTransitions(items);

    expect(res).toEqual({ attempted: 1, enqueued: 0 });
    expect(historyRepo.exists).toHaveBeenCalledTimes(1);
    expect(jobRepo.exists).toHaveBeenCalledTimes(1);
    expect(jobRepo.createIdempotent).not.toHaveBeenCalled();
  });

  it('logs error and continues when historyRepo.exists throws, then warns summary once', async () => {
    const jobRepo = {
      exists: vi.fn().mockResolvedValue(false),
      createIdempotent: vi.fn().mockResolvedValue({ id: 'job-ok' }),
    } as any;
    const historyRepo = {
      // First call throws, second resolves false
      exists: vi.fn().mockRejectedValueOnce(new Error('boom')).mockResolvedValueOnce(false),
    } as any;

    const svc = new NotificationQueueService(jobRepo, historyRepo);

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
    expect(historyRepo.exists).toHaveBeenCalledTimes(2);
    expect(jobRepo.createIdempotent).toHaveBeenCalledTimes(1);

    // Error logged for the thrown first item
    expect(errSpy).toHaveBeenCalledTimes(1);
    expect(errSpy.mock.calls[0][0]).toBe('Failed to enqueue notification transition');

    // Summary warning logged once when there is at least one failure
    expect(warnSpy).toHaveBeenCalledTimes(1);
    expect(warnSpy.mock.calls[0][0]).toBe('Notification enqueue summary');
    expect(warnSpy.mock.calls[0][1]).toEqual(expect.objectContaining({ attempted: 2, enqueued: 1, failed: 1 }));

    warnSpy.mockRestore();
    errSpy.mockRestore();
  });

  it('logs error and continues when createIdempotent throws, then warns summary once', async () => {
    const jobRepo = {
      exists: vi.fn().mockResolvedValue(false),
      // Throw on the second create attempt
      createIdempotent: vi.fn().mockResolvedValueOnce({ id: 'job-ok' }).mockRejectedValueOnce(new Error('db-fail')),
    } as any;
    const historyRepo = {
      exists: vi.fn().mockResolvedValue(false),
    } as any;

    const svc = new NotificationQueueService(jobRepo, historyRepo);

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
    expect(jobRepo.createIdempotent).toHaveBeenCalledTimes(2);

    expect(errSpy).toHaveBeenCalledTimes(1);
    expect(errSpy.mock.calls[0][0]).toBe('Failed to enqueue notification transition');

    expect(warnSpy).toHaveBeenCalledTimes(1);
    expect(warnSpy.mock.calls[0][0]).toBe('Notification enqueue summary');
    expect(warnSpy.mock.calls[0][1]).toEqual(expect.objectContaining({ attempted: 2, enqueued: 1, failed: 1 }));

    warnSpy.mockRestore();
    errSpy.mockRestore();
  });

  // Removed legacy constructor/type-guard coverage test; service now requires repositories explicitly.

  it('repo path: enqueues when neither delivered nor queued', async () => {
    const jobRepo = {
      exists: vi.fn().mockResolvedValue(false),
      createIdempotent: vi.fn().mockResolvedValue({ id: 'job-1' }),
      getById: vi.fn(),
      updateStatus: vi.fn(),
      getByShard: vi.fn(),
      create: vi.fn(),
    } as any;
    const historyRepo = {
      exists: vi.fn().mockResolvedValue(false),
      get: vi.fn(),
      create: vi.fn(),
    } as any;

    const svc = new NotificationQueueService(jobRepo, historyRepo);

    const items: NotificationTransitionItem[] = [
      {
        userId: new UUID('00000000-0000-4000-8000-00000000a001'),
        incidentId: new UUID('11111111-1111-4111-8111-11111111a001'),
        notificationType: 'ENTER',
      },
    ];

    const res = await svc.enqueueTransitions(items);

    expect(res).toEqual({ attempted: 1, enqueued: 1 });
    expect(historyRepo.exists).toHaveBeenCalledTimes(1);
    expect(jobRepo.exists).toHaveBeenCalledTimes(1);
    expect(jobRepo.createIdempotent).toHaveBeenCalledTimes(1);
    expect(jobRepo.createIdempotent.mock.calls[0][0]).toEqual(
      expect.objectContaining({
        userId: '00000000-0000-4000-8000-00000000a001',
        incidentId: '11111111-1111-4111-8111-11111111a001',
        status: 'PENDING',
        metadata: { notificationType: 'ENTER' },
      }),
    );
  });

  it('repo path: skips when already delivered or already queued', async () => {
    const jobRepo = {
      exists: vi.fn().mockResolvedValueOnce(false).mockResolvedValueOnce(true),
      createIdempotent: vi.fn(),
    } as any;
    const historyRepo = {
      exists: vi.fn().mockResolvedValueOnce(true).mockResolvedValueOnce(false),
    } as any;

    const svc = new NotificationQueueService(jobRepo, historyRepo);

    const items: NotificationTransitionItem[] = [
      {
        userId: new UUID('00000000-0000-4000-8000-00000000b001'),
        incidentId: new UUID('11111111-1111-4111-8111-11111111b001'),
        notificationType: 'ENTER',
      },
      {
        userId: new UUID('00000000-0000-4000-8000-00000000b002'),
        incidentId: new UUID('11111111-1111-4111-8111-11111111b002'),
        notificationType: 'EXIT',
      },
    ];

    const res = await svc.enqueueTransitions(items);

    expect(res).toEqual({ attempted: 2, enqueued: 0 });
    expect(historyRepo.exists).toHaveBeenCalledTimes(2);
    expect(jobRepo.exists).toHaveBeenCalledTimes(2);
    expect(jobRepo.createIdempotent).not.toHaveBeenCalled();
  });

  it('repo path: logs and continues when createIdempotent throws', async () => {
    const jobRepo = {
      exists: vi.fn().mockResolvedValue(false),
      createIdempotent: vi.fn().mockRejectedValue(new Error('db-fail')),
    } as any;
    const historyRepo = {
      exists: vi.fn().mockResolvedValue(false),
    } as any;

    const svc = new NotificationQueueService(jobRepo, historyRepo);

    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const errSpy = vi.spyOn(console, 'error').mockImplementation(() => undefined);

    const items: NotificationTransitionItem[] = [
      {
        userId: new UUID('00000000-0000-4000-8000-00000000c001'),
        incidentId: new UUID('11111111-1111-4111-8111-11111111c001'),
        notificationType: 'ENTER',
      },
    ];

    const res = await svc.enqueueTransitions(items);
    expect(res).toEqual({ attempted: 1, enqueued: 0 });
    expect(errSpy).toHaveBeenCalledTimes(1);
    expect(warnSpy).toHaveBeenCalledTimes(1);

    warnSpy.mockRestore();
    errSpy.mockRestore();
  });

  it('repo path: logs and continues when jobRepo.exists throws', async () => {
    const jobRepo = {
      exists: vi.fn().mockRejectedValue(new Error('exists-fail')),
      createIdempotent: vi.fn(),
    } as any;
    const historyRepo = {
      exists: vi.fn().mockResolvedValue(false),
    } as any;

    const svc = new NotificationQueueService(jobRepo, historyRepo);

    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const errSpy = vi.spyOn(console, 'error').mockImplementation(() => undefined);

    const items: NotificationTransitionItem[] = [
      {
        userId: new UUID('00000000-0000-4000-8000-00000000d001'),
        incidentId: new UUID('11111111-1111-4111-8111-11111111d001'),
        notificationType: 'EXIT',
      },
    ];

    const res = await svc.enqueueTransitions(items);
    expect(res).toEqual({ attempted: 1, enqueued: 0 });
    expect(errSpy).toHaveBeenCalledTimes(1);
    expect(warnSpy).toHaveBeenCalledTimes(1);

    warnSpy.mockRestore();
    errSpy.mockRestore();
  });
});
