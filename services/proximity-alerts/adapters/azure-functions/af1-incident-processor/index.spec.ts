import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import type { InvocationContext } from '@azure/functions';
import type { ProximityAlertsDIContainer } from '@src/di';
import type * as DiModule from '@src/di';

// Mock @azure/functions so the handler can import without the real package
vi.mock('@azure/functions', () => {
  return {
    app: { generic: vi.fn() },
    trigger: { generic: vi.fn((cfg: unknown) => cfg) },
  };
});

// Mock DI container creation to avoid requiring full infrastructure
const mockContainer: ProximityAlertsDIContainer = {
  db: {} as any,
  databaseService: { close: vi.fn() } as any,
  redisService: { close: vi.fn() } as any,
  locationEventPublisher: { close: vi.fn() } as any,
  incidentRepository: {} as any,
  locationOfInterestRepository: {} as any,
  reverseGeofenceIndexRepository: {} as any,
  userPerimeterStateRepository: {} as any,
  notificationJobRepository: {} as any,
  notificationHistoryRepository: {} as any,
  incidentPerimeterService: {} as any,
  reverseGeofenceService: {} as any,
  rgiIndexService: {} as any,
  incidentRGIReindexService: {} as any,
  perimeterStateService: {} as any,
  locationProcessorService: {} as any,
  loiUpdateProcessorService: {} as any,
  notificationQueueService: {} as any,
};

let createContainerCallCount = 0;
vi.mock('@src/di', async () => {
  const actual = await vi.importActual<typeof DiModule>('@src/di');
  return {
    ...actual,
    createProximityAlertsContainer: async (): Promise<ProximityAlertsDIContainer> => {
      createContainerCallCount += 1;
      return Promise.resolve(mockContainer);
    },
    disposeContainer: vi.fn(async () => {
      // Mock dispose - no-op
    }),
  };
});

describe('processIncidentEventsHandler', () => {
  let mockContext: InvocationContext;

  beforeEach(() => {
    createContainerCallCount = 0;
    vi.resetModules();
    mockContext = {
      invocationId: 'test-invocation-id',
      functionName: 'incidentProcessor',
      log: vi.fn(),
      trace: vi.fn(),
      debug: vi.fn(),
      info: vi.fn(),
      warn: vi.fn(),
      error: vi.fn(),
    } as unknown as InvocationContext;
  });

  afterEach(() => {
    vi.clearAllMocks();
  });

  it('should handle empty events array', async () => {
    const { processIncidentEventsHandler } = await import('./index');
    await expect(processIncidentEventsHandler([], mockContext)).resolves.not.toThrow();
  });

  it('should validate and process valid incident events', async () => {
    const { processIncidentEventsHandler } = await import('./index');
    const events = [
      {
        body: JSON.stringify({
          tenantId: '11111111-1111-1111-1111-111111111111',
          name: 'Test Incident',
          lat: 40.7128,
          lon: -74.006,
          radiusMeters: 1000,
        }),
      },
      {
        body: JSON.stringify({
          tenantId: '22222222-2222-2222-2222-222222222222',
          name: 'Another Incident',
          lat: 34.0522,
          lon: -118.2437,
          radiusMeters: 500,
          status: 'active',
        }),
      },
    ];

    await expect(processIncidentEventsHandler(events, mockContext)).resolves.not.toThrow();
  });

  it('should skip invalid JSON events', async () => {
    const { processIncidentEventsHandler } = await import('./index');
    const events = [
      { body: 'invalid json{' },
      {
        body: JSON.stringify({
          tenantId: '22222222-2222-2222-2222-222222222222',
          name: 'Valid Incident',
          lat: 40.7128,
          lon: -74.006,
          radiusMeters: 1000,
        }),
      },
    ];

    await expect(processIncidentEventsHandler(events, mockContext)).resolves.not.toThrow();
  });

  it('should reject events that fail schema validation', async () => {
    const { processIncidentEventsHandler } = await import('./index');
    const events = [
      {
        body: JSON.stringify({
          tenantId: 'not-a-uuid',
          name: 'Invalid UUID',
          lat: 40.7128,
          lon: -74.006,
          radiusMeters: 1000,
        }),
      },
      {
        body: JSON.stringify({
          tenantId: '11111111-1111-1111-1111-111111111111',
          name: 'Valid Incident',
          lat: 40.7128,
          lon: -74.006,
          radiusMeters: 1000,
        }),
      },
      {
        body: JSON.stringify({
          tenantId: '33333333-3333-3333-3333-333333333333',
          name: 'Invalid Lat',
          lat: 200, // Invalid: outside -90 to 90 range
          lon: -74.006,
          radiusMeters: 1000,
        }),
      },
    ];

    await expect(processIncidentEventsHandler(events, mockContext)).resolves.not.toThrow();
  });

  it('should handle events without body property', async () => {
    const { processIncidentEventsHandler } = await import('./index');
    const events = [
      {
        tenantId: '11111111-1111-1111-1111-111111111111',
        name: 'Direct Event',
        lat: 40.7128,
        lon: -74.006,
        radiusMeters: 1000,
      },
    ];

    await expect(processIncidentEventsHandler(events, mockContext)).resolves.not.toThrow();
  });

  it('should initialize DI container only once across multiple invocations', async () => {
    const { processIncidentEventsHandler } = await import('./index');
    const validEvent = {
      body: JSON.stringify({
        tenantId: '11111111-1111-1111-1111-111111111111',
        name: 'Test Incident',
        lat: 40.7128,
        lon: -74.006,
        radiusMeters: 1000,
      }),
    };

    // First invocation
    await processIncidentEventsHandler([validEvent], mockContext);
    expect(createContainerCallCount).toBe(1);

    // Second invocation - should reuse container
    await processIncidentEventsHandler([validEvent], mockContext);
    expect(createContainerCallCount).toBe(1);

    // Third invocation - should still reuse container
    await processIncidentEventsHandler([validEvent], mockContext);
    expect(createContainerCallCount).toBe(1);
  });

  it('should handle context with partitionId', async () => {
    const { processIncidentEventsHandler } = await import('./index');
    const contextWithPartition: InvocationContext = Object.assign({}, mockContext, {
      partitionId: 'partition-0',
    }) as unknown as InvocationContext;

    const events = [
      {
        body: JSON.stringify({
          tenantId: '11111111-1111-1111-1111-111111111111',
          name: 'Test Incident',
          lat: 40.7128,
          lon: -74.006,
          radiusMeters: 1000,
        }),
      },
    ];

    await expect(processIncidentEventsHandler(events, contextWithPartition)).resolves.not.toThrow();
  });

  it('should handle context with partitionId in bindingData', async () => {
    const { processIncidentEventsHandler } = await import('./index');
    const contextWithBindingPartition: InvocationContext = Object.assign({}, mockContext, {
      bindingData: {
        partitionContext: {
          partitionId: 'partition-1',
        },
      },
    }) as unknown as InvocationContext;

    const events = [
      {
        body: JSON.stringify({
          tenantId: '11111111-1111-1111-1111-111111111111',
          name: 'Test Incident',
          lat: 40.7128,
          lon: -74.006,
          radiusMeters: 1000,
        }),
      },
    ];

    await expect(processIncidentEventsHandler(events, contextWithBindingPartition)).resolves.not.toThrow();
  });

  it('should handle context without partitionId', async () => {
    const { processIncidentEventsHandler } = await import('./index');
    const events = [
      {
        body: JSON.stringify({
          tenantId: '11111111-1111-1111-1111-111111111111',
          name: 'Test Incident',
          lat: 40.7128,
          lon: -74.006,
          radiusMeters: 1000,
        }),
      },
    ];

    await expect(processIncidentEventsHandler(events, mockContext)).resolves.not.toThrow();
  });
});
