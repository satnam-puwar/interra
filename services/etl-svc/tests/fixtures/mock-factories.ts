/**
 * Mock Factory Functions for ETL Service Tests
 *
 * Provides reusable mock factories following the pattern established in other services
 * (attachment-svc, identity-svc, etc.) to avoid `as unknown as` type casting.
 */

import type { IAuthorizationService, Principal } from '@intterra/authz';
import type { EventContext, EventLoggingContext } from '@intterra/event-log';
import { createEventLoggingContext, type Ctx } from '@intterra/event-log';
import { createPinoLoggingContext } from '@intterra/mediator';
import { UUID } from '@intterra/shared-domain/value-objects';
import type { IIntegrationProfileRepository } from '@domain/repositories/integration-profile.repo.interface';
import type { ITemporalClient } from '@domain/ports/temporal-client.port';
import type { IJobScheduler } from '@domain/ports/job-scheduler.port';
import { type MockedObject, vi } from 'vitest';

// ============================================================================
// Common Test IDs
// ============================================================================

export const user1Id = new UUID('550e8400-e29b-41d4-a716-446655440000');
export const tenant1Id = new UUID('67498291-cd19-4d59-a9a9-826c467812de');

// ============================================================================
// Principal
// ============================================================================

export function createMockPrincipal(overrides: Partial<Principal> = {}): Principal {
  return {
    authenticated: true,
    userId: user1Id,
    tenantId: tenant1Id,
    ...overrides,
  };
}

// ============================================================================
// Authorization
// ============================================================================

export function createMockAuthorizationService(): MockedObject<IAuthorizationService> {
  return {
    can: vi.fn().mockResolvedValue(true),
    enforceOrThrow: vi.fn().mockResolvedValue(undefined),
  };
}

// ============================================================================
// Repositories
// ============================================================================

export function createMockIntegrationProfileRepository(): MockedObject<IIntegrationProfileRepository> {
  return {
    save: vi.fn(),
    findById: vi.fn(),
    findMany: vi.fn(),
  };
}

// ============================================================================
// Ports / External Services
// ============================================================================

export function createMockTemporalClient(): MockedObject<ITemporalClient> {
  return {
    connect: vi.fn().mockResolvedValue(undefined),
    createSchedule: vi.fn().mockResolvedValue(undefined),
    updateSchedule: vi.fn().mockResolvedValue(undefined),
    pauseSchedule: vi.fn().mockResolvedValue(undefined),
    unpauseSchedule: vi.fn().mockResolvedValue(undefined),
    deleteSchedule: vi.fn().mockResolvedValue(undefined),
    startWorkflow: vi.fn().mockResolvedValue('mock-run-id'),
    isHealthy: vi.fn().mockResolvedValue(true),
    close: vi.fn().mockResolvedValue(undefined),
  };
}

export function createMockJobScheduler(): MockedObject<IJobScheduler> {
  return {
    connect: vi.fn().mockResolvedValue(undefined),
    createSchedule: vi.fn().mockResolvedValue({
      scheduleId: 'mock-schedule-id',
      workflowId: 'mock-workflow-id',
      scheduleCreated: true,
    }),
    pauseSchedule: vi.fn().mockResolvedValue(undefined),
    unpauseSchedule: vi.fn().mockResolvedValue(undefined),
    deleteSchedule: vi.fn().mockResolvedValue(undefined),
    startJob: vi.fn().mockResolvedValue('mock-run-id'),
    isHealthy: vi.fn().mockResolvedValue(true),
    close: vi.fn().mockResolvedValue(undefined),
  };
}

// ============================================================================
// Context
// ============================================================================

export function buildMockedContext(
  overrides: {
    principal?: Principal;
    resolvedTenantId?: UUID;
  } = {},
): Ctx {
  const principal = overrides.principal ?? createMockPrincipal();
  const resolvedTenantId = overrides.resolvedTenantId ?? principal.tenantId;
  const logger = createPinoLoggingContext();
  const eventCtx: EventContext = {
    service: 'etl-svc',
    userId: principal.userId,
    tenantId: resolvedTenantId,
    occurredAt: new Date().toISOString(),
  };
  const events = createEventLoggingContext(eventCtx);
  return {
    principal,
    resolvedTenantId,
    ...logger,
    ...events,
  };
}

/**
 * Creates a mock context with vi.fn() spies for the events.add method.
 * Use this when you need to verify events.add was called.
 */
export function buildMockedContextWithSpies(
  overrides: {
    principal?: Principal;
    resolvedTenantId?: UUID;
  } = {},
): Ctx & {
  events: EventLoggingContext['events'] & { add: ReturnType<typeof vi.fn> };
  logger: {
    info: ReturnType<typeof vi.fn>;
    error: ReturnType<typeof vi.fn>;
    warn: ReturnType<typeof vi.fn>;
    debug: ReturnType<typeof vi.fn>;
    trace: ReturnType<typeof vi.fn>;
    fatal: ReturnType<typeof vi.fn>;
  };
} {
  const principal = overrides.principal ?? createMockPrincipal();
  const resolvedTenantId = overrides.resolvedTenantId ?? principal.tenantId;
  const eventCtx: EventContext = {
    service: 'etl-svc',
    userId: principal.userId,
    tenantId: resolvedTenantId,
    occurredAt: new Date().toISOString(),
  };
  const baseEvents = createEventLoggingContext(eventCtx);
  const addSpy = vi.fn(baseEvents.events.add.bind(baseEvents.events));

  // Create logger spies
  const loggerSpies = {
    info: vi.fn(),
    error: vi.fn(),
    warn: vi.fn(),
    debug: vi.fn(),
    trace: vi.fn(),
    fatal: vi.fn(),
  };

  return {
    principal,
    resolvedTenantId,
    logger: loggerSpies,
    events: {
      ...baseEvents.events,
      add: addSpy,
    },
  };
}
