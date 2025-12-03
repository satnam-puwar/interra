import type { IEventLogRepository } from '@domain/repositories/event-log.repo';
import type { IAuthorizationService, Principal } from '@intterra/authz';
import { ForbiddenError } from '@intterra/errors';
import { createEventLoggingContext, type Ctx } from '@intterra/event-log';
import { createPinoLoggingContext } from '@intterra/mediator';
import { UUID } from '@intterra/shared-domain/value-objects';
import { SERVICE_NAME } from '@src/service-name';
import {
  createMockAuthorizationService,
  createMockEventLogRepository,
  createMockPrincipal,
  tenant1Id,
} from '@src/tests/fixtures';
import type { MockedObject } from 'vitest';
import { beforeEach, describe, expect, it } from 'vitest';
import type { GetAggregate } from './get-aggregate.use-case';
import { makeGetAggregate } from './get-aggregate.use-case';

describe('GetAggregate', () => {
  let useCase: GetAggregate;
  let eventLogRepository: MockedObject<IEventLogRepository>;
  let authorizationService: MockedObject<IAuthorizationService>;
  let principal: Principal;
  let ctx: Ctx;

  beforeEach(() => {
    eventLogRepository = createMockEventLogRepository();
    authorizationService = createMockAuthorizationService();

    useCase = makeGetAggregate({
      eventLogRepository,
      authorizationService,
    });

    principal = createMockPrincipal();
    const resolvedTenantId = tenant1Id;
    const logger = createPinoLoggingContext();
    const eventCtx = {
      service: SERVICE_NAME,
      userId: principal.userId,
      tenantId: resolvedTenantId,
      occurredAt: new Date().toISOString(),
    };
    const events = createEventLoggingContext(eventCtx);

    ctx = {
      principal,
      resolvedTenantId,
      ...logger,
      ...events,
    };
  });

  describe('handle', () => {
    it('should return aggregation results for daily_counts', async () => {
      const fromDate = new Date('2024-01-01T00:00:00Z');
      const toDate = new Date('2024-01-31T23:59:59Z');

      const mockAggregationResult = {
        aggregationType: 'daily_counts',
        period: {
          from: fromDate,
          to: toDate,
        },
        results: [
          {
            date: '2024-01-01',
            totalEvents: 150,
            breakdown: {
              'user.login': 50,
              'user.logout': 40,
              'data.access': 60,
            },
          },
          {
            date: '2024-01-02',
            totalEvents: 200,
            breakdown: {
              'user.login': 70,
              'user.logout': 60,
              'data.access': 70,
            },
          },
        ],
        summary: {
          totalEvents: 350,
          averagePerDay: 175,
          peakDay: '2024-01-02',
          peakEvents: 200,
        },
      };

      eventLogRepository.aggregate.mockResolvedValue(mockAggregationResult);

      const request = {
        criteria: {
          tenantId: tenant1Id,
          aggregationType: 'daily_counts' as const,
          fromDate,
          toDate,
        },
      };

      const result = await useCase.handle(ctx, request);

      expect(result).toEqual({ result: mockAggregationResult });
      expect(authorizationService.enforceOrThrow).toHaveBeenCalledWith(
        principal,
        'read',
        {
          kind: 'event-log',
          uri: `tenant/${tenant1Id.attributes.value}/event/aggregate`,
          tenant: tenant1Id,
          service: SERVICE_NAME,
        },
        'fine',
      );
      expect(eventLogRepository.aggregate).toHaveBeenCalledWith(
        {
          tenantId: tenant1Id,
          aggregationType: 'daily_counts',
          fromDate,
          toDate,
        },
        tenant1Id,
      );
    });

    it('should return aggregation results for service_summary', async () => {
      const fromDate = new Date('2024-01-01T00:00:00Z');
      const toDate = new Date('2024-01-31T23:59:59Z');

      const mockAggregationResult = {
        aggregationType: 'service_summary',
        period: {
          from: fromDate,
          to: toDate,
        },
        results: [
          {
            totalEvents: 1500,
            breakdown: {
              'identity-svc': 500,
              'incident-svc': 600,
              'attachment-svc': 400,
            },
          },
        ],
        summary: {
          totalEvents: 1500,
        },
      };

      eventLogRepository.aggregate.mockResolvedValue(mockAggregationResult);

      const request = {
        criteria: {
          tenantId: tenant1Id,
          aggregationType: 'service_summary' as const,
          fromDate,
          toDate,
        },
      };

      const result = await useCase.handle(ctx, request);

      expect(result).toEqual({ result: mockAggregationResult });
      expect(eventLogRepository.aggregate).toHaveBeenCalledWith(
        {
          tenantId: tenant1Id,
          aggregationType: 'service_summary',
          fromDate,
          toDate,
        },
        tenant1Id,
      );
    });

    it('should return aggregation results for event_type_summary with filters', async () => {
      const fromDate = new Date('2024-01-01T00:00:00Z');
      const toDate = new Date('2024-01-31T23:59:59Z');

      const mockAggregationResult = {
        aggregationType: 'event_type_summary',
        period: {
          from: fromDate,
          to: toDate,
        },
        results: [
          {
            totalEvents: 800,
            breakdown: {
              'user.login': 300,
              'user.logout': 250,
              'user.password_reset': 250,
            },
          },
        ],
        summary: {
          totalEvents: 800,
        },
      };

      eventLogRepository.aggregate.mockResolvedValue(mockAggregationResult);

      const request = {
        criteria: {
          tenantId: tenant1Id,
          aggregationType: 'event_type_summary' as const,
          service: 'identity-svc',
          fromDate,
          toDate,
        },
      };

      const result = await useCase.handle(ctx, request);

      expect(result).toEqual({ result: mockAggregationResult });
      expect(eventLogRepository.aggregate).toHaveBeenCalledWith(
        {
          tenantId: tenant1Id,
          aggregationType: 'event_type_summary',
          service: 'identity-svc',
          fromDate,
          toDate,
        },
        tenant1Id,
      );
    });

    it('should return aggregation results for hourly_counts', async () => {
      const fromDate = new Date('2024-01-01T00:00:00Z');
      const toDate = new Date('2024-01-01T23:59:59Z');

      const mockAggregationResult = {
        aggregationType: 'hourly_counts',
        period: {
          from: fromDate,
          to: toDate,
        },
        results: [
          {
            date: '2024-01-01T08:00:00Z',
            totalEvents: 45,
          },
          {
            date: '2024-01-01T09:00:00Z',
            totalEvents: 78,
          },
          {
            date: '2024-01-01T10:00:00Z',
            totalEvents: 92,
          },
        ],
        summary: {
          totalEvents: 215,
          averagePerDay: 215,
        },
      };

      eventLogRepository.aggregate.mockResolvedValue(mockAggregationResult);

      const request = {
        criteria: {
          tenantId: tenant1Id,
          aggregationType: 'hourly_counts' as const,
          fromDate,
          toDate,
        },
      };

      const result = await useCase.handle(ctx, request);

      expect(result).toEqual({ result: mockAggregationResult });
      expect(eventLogRepository.aggregate).toHaveBeenCalledWith(
        {
          tenantId: tenant1Id,
          aggregationType: 'hourly_counts',
          fromDate,
          toDate,
        },
        tenant1Id,
      );
    });

    it('should include groupBy parameter when provided', async () => {
      const fromDate = new Date('2024-01-01T00:00:00Z');
      const toDate = new Date('2024-01-31T23:59:59Z');

      const mockAggregationResult = {
        aggregationType: 'daily_counts',
        period: {
          from: fromDate,
          to: toDate,
        },
        results: [],
        summary: {
          totalEvents: 0,
        },
      };

      eventLogRepository.aggregate.mockResolvedValue(mockAggregationResult);

      const request = {
        criteria: {
          tenantId: tenant1Id,
          aggregationType: 'daily_counts' as const,
          fromDate,
          toDate,
          groupBy: 'eventType',
        },
      };

      const result = await useCase.handle(ctx, request);

      expect(result).toEqual({ result: mockAggregationResult });
      expect(eventLogRepository.aggregate).toHaveBeenCalledWith(
        {
          tenantId: tenant1Id,
          aggregationType: 'daily_counts',
          fromDate,
          toDate,
          groupBy: 'eventType',
        },
        tenant1Id,
      );
    });

    it('should enforce tenant isolation by scoping criteria to resolved tenant', async () => {
      const differentTenantId = new UUID();
      const fromDate = new Date('2024-01-01T00:00:00Z');
      const toDate = new Date('2024-01-31T23:59:59Z');

      const mockAggregationResult = {
        aggregationType: 'daily_counts',
        period: {
          from: fromDate,
          to: toDate,
        },
        results: [],
        summary: {
          totalEvents: 0,
        },
      };

      eventLogRepository.aggregate.mockResolvedValue(mockAggregationResult);

      // Request with different tenant ID (should be overridden)
      const request = {
        criteria: {
          tenantId: differentTenantId,
          aggregationType: 'daily_counts' as const,
          fromDate,
          toDate,
        },
      };

      await useCase.handle(ctx, request);

      // Should use ctx.resolvedTenantId, not the one from request
      expect(eventLogRepository.aggregate).toHaveBeenCalledWith(
        {
          tenantId: tenant1Id, // Uses ctx.resolvedTenantId
          aggregationType: 'daily_counts',
          fromDate,
          toDate,
        },
        tenant1Id,
      );
    });

    it('should throw ForbiddenError when authorization fails', async () => {
      authorizationService.enforceOrThrow.mockRejectedValue(
        new ForbiddenError('User does not have permission to read event aggregates'),
      );

      const fromDate = new Date('2024-01-01T00:00:00Z');
      const toDate = new Date('2024-01-31T23:59:59Z');

      const request = {
        criteria: {
          tenantId: tenant1Id,
          aggregationType: 'daily_counts' as const,
          fromDate,
          toDate,
        },
      };

      await expect(useCase.handle(ctx, request)).rejects.toThrow(ForbiddenError);
      expect(eventLogRepository.aggregate).not.toHaveBeenCalled();
    });

    it('should return empty results when no data matches criteria', async () => {
      const fromDate = new Date('2024-01-01T00:00:00Z');
      const toDate = new Date('2024-01-31T23:59:59Z');

      const emptyAggregationResult = {
        aggregationType: 'daily_counts',
        period: {
          from: fromDate,
          to: toDate,
        },
        results: [],
        summary: {
          totalEvents: 0,
        },
      };

      eventLogRepository.aggregate.mockResolvedValue(emptyAggregationResult);

      const request = {
        criteria: {
          tenantId: tenant1Id,
          aggregationType: 'daily_counts' as const,
          fromDate,
          toDate,
        },
      };

      const result = await useCase.handle(ctx, request);

      expect(result).toEqual({ result: emptyAggregationResult });
      expect(result.result.results).toHaveLength(0);
      expect(result.result.summary.totalEvents).toBe(0);
    });

    it('should handle aggregation with specific event type filter', async () => {
      const fromDate = new Date('2024-01-01T00:00:00Z');
      const toDate = new Date('2024-01-31T23:59:59Z');

      const mockAggregationResult = {
        aggregationType: 'daily_counts',
        period: {
          from: fromDate,
          to: toDate,
        },
        results: [
          {
            date: '2024-01-01',
            totalEvents: 50,
          },
        ],
        summary: {
          totalEvents: 50,
        },
      };

      eventLogRepository.aggregate.mockResolvedValue(mockAggregationResult);

      const request = {
        criteria: {
          tenantId: tenant1Id,
          aggregationType: 'daily_counts' as const,
          eventType: 'user.login',
          fromDate,
          toDate,
        },
      };

      const result = await useCase.handle(ctx, request);

      expect(result).toEqual({ result: mockAggregationResult });
      expect(eventLogRepository.aggregate).toHaveBeenCalledWith(
        {
          tenantId: tenant1Id,
          aggregationType: 'daily_counts',
          eventType: 'user.login',
          fromDate,
          toDate,
        },
        tenant1Id,
      );
    });

    it('should handle repository errors gracefully', async () => {
      const fromDate = new Date('2024-01-01T00:00:00Z');
      const toDate = new Date('2024-01-31T23:59:59Z');

      const repositoryError = new Error('Database connection failed');
      eventLogRepository.aggregate.mockRejectedValue(repositoryError);

      const request = {
        criteria: {
          tenantId: tenant1Id,
          aggregationType: 'daily_counts' as const,
          fromDate,
          toDate,
        },
      };

      await expect(useCase.handle(ctx, request)).rejects.toThrow('Database connection failed');
      expect(authorizationService.enforceOrThrow).toHaveBeenCalled();
    });
  });

  describe('enforceAggregateAccess', () => {
    it('should enforce authorization with correct resource descriptor', async () => {
      const fromDate = new Date('2024-01-01T00:00:00Z');
      const toDate = new Date('2024-01-31T23:59:59Z');

      const mockAggregationResult = {
        aggregationType: 'daily_counts',
        period: {
          from: fromDate,
          to: toDate,
        },
        results: [],
        summary: {
          totalEvents: 0,
        },
      };

      eventLogRepository.aggregate.mockResolvedValue(mockAggregationResult);

      const request = {
        criteria: {
          tenantId: tenant1Id,
          aggregationType: 'daily_counts' as const,
          fromDate,
          toDate,
        },
      };

      await useCase.handle(ctx, request);

      expect(authorizationService.enforceOrThrow).toHaveBeenCalledWith(
        principal,
        'read',
        {
          kind: 'event-log',
          uri: `tenant/${tenant1Id.attributes.value}/event/aggregate`,
          tenant: tenant1Id,
          service: SERVICE_NAME,
        },
        'fine',
      );
    });
  });
});
