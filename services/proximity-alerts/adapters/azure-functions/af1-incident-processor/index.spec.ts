import { describe, it, expect, vi, beforeEach } from 'vitest';
import { processIncidentEventsHandler } from './index';
import type { InvocationContext } from '@azure/functions';

describe('processIncidentEventsHandler', () => {
  let mockContext: InvocationContext;

  beforeEach(() => {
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

  it('should handle empty events array', async () => {
    await expect(processIncidentEventsHandler([], mockContext)).resolves.not.toThrow();
  });

  it('should process valid JSON events', async () => {
    const events = [
      { body: JSON.stringify({ id: '1', type: 'incident.created' }) },
      { body: JSON.stringify({ id: '2', type: 'incident.updated' }) },
    ];

    await expect(processIncidentEventsHandler(events, mockContext)).resolves.not.toThrow();
  });

  it('should skip invalid JSON events', async () => {
    const events = [{ body: 'invalid json{' }, { body: JSON.stringify({ id: '2', type: 'incident.updated' }) }];

    await expect(processIncidentEventsHandler(events, mockContext)).resolves.not.toThrow();
  });

  it('should handle events without body property', async () => {
    const events = [{ id: '1', type: 'incident.created' }];

    await expect(processIncidentEventsHandler(events, mockContext)).resolves.not.toThrow();
  });
});
