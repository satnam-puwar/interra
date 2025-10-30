import { describe, it, expect, vi, beforeEach } from 'vitest';

// Mock @azure/functions so the handler can import without the real package
vi.mock('@azure/functions', () => {
  return {
    app: { generic: vi.fn() },
    trigger: { generic: vi.fn(cfg => cfg) },
  };
});

// Mock DI container used by the handler
const mockedProcessLocationEvents = vi.fn();
vi.mock('@app/di', () => ({
  createProximityAlertsContainer: vi.fn(async () =>
    Promise.resolve({
      locationProcessorService: { processLocationEvents: mockedProcessLocationEvents },
    }),
  ),
}));

describe('af2 processLocationEventsHandler', () => {
  beforeEach(() => vi.resetModules());

  it('returns early when events array is empty', async () => {
    const { processLocationEventsHandler } = await import('./index.ts');
    await processLocationEventsHandler([], {} as any);
  });

  it('filters invalid events and processes only valid ones', async () => {
    const { processLocationEventsHandler } = await import('./index.ts');

    const valid = JSON.stringify({
      userId: '11111111-1111-1111-1111-111111111111',
      lat: 40,
      lon: -70,
    });
    const invalid = JSON.stringify({ userId: 'not-a-uuid', lat: 200, lon: 0 });

    const ctx: any = { partitionContext: { partitionId: 'p0' } };
    await processLocationEventsHandler([valid, invalid], ctx as any);

    expect(mockedProcessLocationEvents).toHaveBeenCalledTimes(1);
    const [[args]] = mockedProcessLocationEvents.mock.calls;
    expect(Array.isArray(args)).toBe(true);
    expect(args.length).toBe(1);
    expect(args[0]).toMatchObject({ userId: expect.any(String), lat: 40, lon: -70 });
  });
});
