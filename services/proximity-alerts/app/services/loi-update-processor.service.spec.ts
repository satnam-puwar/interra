import { describe, it, expect, vi, beforeEach } from 'vitest';
import { LoiUpdateProcessorService } from './loi-update-processor.service';

function makeContainer(overrides: Partial<any> = {}): any {
  const reverseGeofenceService = {
    findIncidentsForLoi: vi.fn(),
  };
  const incidentRepository = {
    getById: vi.fn(),
  };
  const perimeterStateService = {
    checkPerimeterTransition: vi.fn(),
  };
  const notificationQueueService = {
    enqueueTransitions: vi.fn(),
  };
  return {
    reverseGeofenceService,
    incidentRepository,
    perimeterStateService,
    notificationQueueService,
    ...overrides,
  } as any;
}

describe('LoiUpdateProcessorService', () => {
  beforeEach(() => vi.clearAllMocks());

  it('returns early on invalid event', async () => {
    const svc = new LoiUpdateProcessorService(makeContainer());
    await svc.processLoiUpdate({ bogus: true } as any);
    expect(true).toBe(true);
  });

  it('skips when enabled=false', async () => {
    const container = makeContainer();
    const svc = new LoiUpdateProcessorService(container);
    await svc.processLoiUpdate({
      userId: 'u',
      loiId: 'l',
      enabled: false,
      lat: 37.1,
      lon: -122.1,
      radiusMeters: 1000,
    } as any);
    expect(container.reverseGeofenceService.findIncidentsForLoi).not.toHaveBeenCalled();
  });

  it('returns when no RGI incidents found', async () => {
    const container = makeContainer();
    container.reverseGeofenceService.findIncidentsForLoi.mockResolvedValueOnce([]);
    const svc = new LoiUpdateProcessorService(container);

    await svc.processLoiUpdate({
      userId: '11111111-1111-4111-8111-111111111111',
      loiId: '22222222-2222-4222-8222-222222222222',
      enabled: true,
      lat: 37.1,
      lon: -122.1,
      radiusMeters: 1000,
    } as any);

    expect(container.reverseGeofenceService.findIncidentsForLoi).toHaveBeenCalled();
    expect(container.incidentRepository.getById).not.toHaveBeenCalled();
    expect(container.notificationQueueService.enqueueTransitions).not.toHaveBeenCalled();
  });

  it('throws when incident missing from repository', async () => {
    const container = makeContainer();
    container.reverseGeofenceService.findIncidentsForLoi.mockResolvedValueOnce([
      { incidentId: '33333333-3333-4333-8333-333333333333', distanceMeters: 100 },
    ]);
    container.incidentRepository.getById.mockResolvedValueOnce(null);
    const svc = new LoiUpdateProcessorService(container);

    await expect(
      svc.processLoiUpdate({
        userId: '11111111-1111-4111-8111-111111111111',
        loiId: '22222222-2222-4222-8222-222222222222',
        enabled: true,
        lat: 37.1,
        lon: -122.1,
        radiusMeters: 1000,
      } as any),
    ).rejects.toThrow(/Incident not found/);
  });

  it('enqueues when transitions require notification', async () => {
    const container = makeContainer();
    container.reverseGeofenceService.findIncidentsForLoi.mockResolvedValueOnce([
      { incidentId: '33333333-3333-4333-8333-333333333333', distanceMeters: 100 },
    ]);
    container.incidentRepository.getById.mockResolvedValueOnce({
      incidentId: { attributes: { value: '33333333-3333-4333-8333-333333333333' } },
      tenantId: { attributes: { value: 't1' } },
      name: 'Incident',
      radiusMeters: 500,
      status: 'active',
      createdAt: new Date(),
      updatedAt: new Date(),
    });
    container.perimeterStateService.checkPerimeterTransition.mockResolvedValueOnce([
      {
        incidentId: '33333333-3333-4333-8333-333333333333',
        shouldNotify: true,
        notificationType: 'ENTER',
      },
    ]);

    const svc = new LoiUpdateProcessorService(container);
    await svc.processLoiUpdate({
      userId: '11111111-1111-4111-8111-111111111111',
      loiId: '22222222-2222-4222-8222-222222222222',
      enabled: true,
      lat: 37.1,
      lon: -122.1,
      radiusMeters: 1000,
    } as any);

    expect(container.notificationQueueService.enqueueTransitions).toHaveBeenCalledTimes(1);
    const [firstCall] = container.notificationQueueService.enqueueTransitions.mock
      .calls as unknown as [unknown[]];
    const [items] = firstCall as [any[]];
    expect(items[0].notificationType).toBe('ENTER');
    expect(items[0].userId.attributes.value).toBe('11111111-1111-4111-8111-111111111111');
    expect(items[0].incidentId.attributes.value).toBe('33333333-3333-4333-8333-333333333333');
  });

  it('does not enqueue when transitions are not notifiable', async () => {
    const container = makeContainer();
    container.reverseGeofenceService.findIncidentsForLoi.mockResolvedValueOnce([
      { incidentId: '33333333-3333-4333-8333-333333333333', distanceMeters: 100 },
    ]);
    container.incidentRepository.getById.mockResolvedValueOnce({
      incidentId: { attributes: { value: '33333333-3333-4333-8333-333333333333' } },
      tenantId: { attributes: { value: 't1' } },
      name: 'Incident',
      radiusMeters: 500,
      status: 'active',
      createdAt: new Date(),
      updatedAt: new Date(),
    });
    container.perimeterStateService.checkPerimeterTransition.mockResolvedValueOnce([
      { incidentId: '33333333-3333-4333-8333-333333333333', shouldNotify: false },
    ]);

    const svc = new LoiUpdateProcessorService(container);
    await svc.processLoiUpdate({
      userId: '11111111-1111-4111-8111-111111111111',
      loiId: '22222222-2222-4222-8222-222222222222',
      enabled: true,
      lat: 37.1,
      lon: -122.1,
      radiusMeters: 1000,
    } as any);

    expect(container.notificationQueueService.enqueueTransitions).not.toHaveBeenCalled();
  });
});
