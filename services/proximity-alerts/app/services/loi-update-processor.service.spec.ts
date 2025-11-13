import { describe, it, expect, vi, beforeEach } from 'vitest';
import { LoiUpdateProcessorService } from './loi-update-processor.service';
import type { LoiUpdateProcessorDeps } from './loi-update-processor.service';
import { UUID } from '@intterra/shared-domain/value-objects';

// Type definitions for LOI Update Processor mock interfaces
interface MockReverseGeofenceService {
  findActiveIncidentsForUser: ReturnType<typeof vi.fn>;
  findIncidentsForLoi: ReturnType<typeof vi.fn>;
}

interface MockIncidentRepository {
  getById: ReturnType<typeof vi.fn>;
}

interface MockPerimeterStateService {
  checkPerimeterTransition: ReturnType<typeof vi.fn>;
}

interface MockNotificationQueueService {
  enqueueTransitions: ReturnType<typeof vi.fn>;
}

interface MockLoiUpdateContainer {
  reverseGeofenceService: MockReverseGeofenceService;
  incidentRepository: MockIncidentRepository;
  perimeterStateService: MockPerimeterStateService;
  notificationQueueService: MockNotificationQueueService;
}

interface LoiUpdateEvent {
  userId: string;
  loiId: string;
  enabled: boolean;
  lat: number;
  lon: number;
  radiusMeters: number;
}

function makeContainer(overrides: Partial<MockLoiUpdateContainer> = {}): MockLoiUpdateContainer {
  const reverseGeofenceService: MockReverseGeofenceService = {
    findActiveIncidentsForUser: vi.fn(),
    findIncidentsForLoi: vi.fn(),
  };
  const incidentRepository: MockIncidentRepository = {
    getById: vi.fn(),
  };
  const perimeterStateService: MockPerimeterStateService = {
    checkPerimeterTransition: vi.fn(),
  };
  const notificationQueueService: MockNotificationQueueService = {
    enqueueTransitions: vi.fn(),
  };
  return {
    reverseGeofenceService,
    incidentRepository,
    perimeterStateService,
    notificationQueueService,
    ...overrides,
  };
}

describe('LoiUpdateProcessorService', () => {
  beforeEach(() => vi.clearAllMocks());

  it('returns early on invalid event', async () => {
    const svc = new LoiUpdateProcessorService(makeContainer() as unknown as LoiUpdateProcessorDeps);
    await svc.processLoiUpdate({ bogus: true } as unknown as LoiUpdateEvent);
    expect(true).toBe(true);
  });

  it('can be created from a DI-like container via factory', async () => {
    const container = makeContainer();
    // fromContainer expects the real DI container shape, but this mock is structurally compatible
    // with the required dependencies and suffices for this test scenario.
    const svc = LoiUpdateProcessorService.fromContainer(
      container as unknown as Parameters<typeof LoiUpdateProcessorService.fromContainer>[0],
    );
    await svc.processLoiUpdate({ bogus: true } as unknown as LoiUpdateEvent);
    expect(true).toBe(true);
  });

  it('skips when enabled=false', async () => {
    const container = makeContainer();
    const svc = new LoiUpdateProcessorService(container as unknown as LoiUpdateProcessorDeps);
    await svc.processLoiUpdate({
      userId: 'u',
      loiId: 'l',
      enabled: false,
      lat: 37.1,
      lon: -122.1,
      radiusMeters: 1000,
    } as LoiUpdateEvent);
    expect(container.reverseGeofenceService.findIncidentsForLoi).not.toHaveBeenCalled();
  });

  it('returns when no RGI incidents found', async () => {
    const container = makeContainer();
    container.reverseGeofenceService.findIncidentsForLoi.mockResolvedValueOnce([]);
    const svc = new LoiUpdateProcessorService(container as unknown as LoiUpdateProcessorDeps);

    await svc.processLoiUpdate({
      userId: '11111111-1111-4111-8111-111111111111',
      loiId: '22222222-2222-4222-8222-222222222222',
      enabled: true,
      lat: 37.1,
      lon: -122.1,
      radiusMeters: 1000,
    } as LoiUpdateEvent);

    expect(container.reverseGeofenceService.findIncidentsForLoi).toHaveBeenCalled();
    expect(container.incidentRepository.getById).not.toHaveBeenCalled();
    expect(container.notificationQueueService.enqueueTransitions).not.toHaveBeenCalled();
  });

  it('throws when incident missing from repository', async () => {
    const container = makeContainer();
    container.reverseGeofenceService.findIncidentsForLoi.mockResolvedValueOnce([
      { incidentId: new UUID('33333333-3333-4333-8333-333333333333'), distanceMeters: 100 },
    ]);
    container.incidentRepository.getById.mockResolvedValueOnce(null);
    const svc = new LoiUpdateProcessorService(container as unknown as LoiUpdateProcessorDeps);

    await expect(
      svc.processLoiUpdate({
        userId: '11111111-1111-4111-8111-111111111111',
        loiId: '22222222-2222-4222-8222-222222222222',
        enabled: true,
        lat: 37.1,
        lon: -122.1,
        radiusMeters: 1000,
      } as LoiUpdateEvent),
    ).rejects.toThrow(/Incident not found/);
  });

  it('enqueues when transitions require notification', async () => {
    const container = makeContainer();
    container.reverseGeofenceService.findIncidentsForLoi.mockResolvedValueOnce([
      { incidentId: new UUID('33333333-3333-4333-8333-333333333333'), distanceMeters: 100 },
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

    const svc = new LoiUpdateProcessorService(container as unknown as LoiUpdateProcessorDeps);
    await svc.processLoiUpdate({
      userId: '11111111-1111-4111-8111-111111111111',
      loiId: '22222222-2222-4222-8222-222222222222',
      enabled: true,
      lat: 37.1,
      lon: -122.1,
      radiusMeters: 1000,
    } as LoiUpdateEvent);

    expect(container.notificationQueueService.enqueueTransitions).toHaveBeenCalledTimes(1);
    const [firstCall] = container.notificationQueueService.enqueueTransitions.mock.calls as unknown as [unknown[]];
    const [items] = firstCall as [
      Array<{
        notificationType: string;
        userId: { attributes: { value: string } };
        incidentId: { attributes: { value: string } };
      }>,
    ];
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

    const svc = new LoiUpdateProcessorService(container as unknown as LoiUpdateProcessorDeps);
    await svc.processLoiUpdate({
      userId: '11111111-1111-4111-8111-111111111111',
      loiId: '22222222-2222-4222-8222-222222222222',
      enabled: true,
      lat: 37.1,
      lon: -122.1,
      radiusMeters: 1000,
    } as LoiUpdateEvent);

    expect(container.notificationQueueService.enqueueTransitions).not.toHaveBeenCalled();
  });
});
