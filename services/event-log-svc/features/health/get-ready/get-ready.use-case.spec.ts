import type { IDatabaseService, IServiceBusConsumer } from '@domain/interfaces';
import type { Ctx } from '@intterra/event-log';
import { buildMockedContext, createMockDatabaseService, createMockServiceBusConsumer } from 'tests/fixtures';
import type { MockedObject } from 'vitest';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { GetReadyUseCase, type Deps } from './get-ready.use-case';

describe('GetReadyUseCase', () => {
  let useCase: GetReadyUseCase;
  let mockDbService: MockedObject<IDatabaseService>;
  let mockServiceBusConsumer: MockedObject<IServiceBusConsumer>;
  let mockCtx: Ctx;

  beforeEach(() => {
    vi.clearAllMocks();

    mockDbService = createMockDatabaseService();
    mockServiceBusConsumer = createMockServiceBusConsumer();
    mockCtx = buildMockedContext();
  });

  describe('All Services Healthy', () => {
    it('should return ready when all services are healthy', async () => {
      mockDbService.isHealthy.mockResolvedValue(true);
      mockServiceBusConsumer.healthCheck.mockReturnValue({
        healthy: true,
        started: true,
        connected: true,
        receiverActive: true,
      });

      const deps: Deps = {
        dbService: mockDbService,
        serviceBusConsumer: mockServiceBusConsumer,
      };

      useCase = new GetReadyUseCase(deps);

      const result = await useCase.handle(mockCtx, undefined);

      expect(result.ready).toBe(true);
      expect(result.checks.database).toBe('healthy');
      expect(result.checks.serviceBus).toBe('healthy');
    });

    it('should check database health', async () => {
      mockDbService.isHealthy.mockResolvedValue(true);
      mockServiceBusConsumer.healthCheck.mockReturnValue({
        healthy: true,
        started: true,
        connected: true,
        receiverActive: true,
      });

      const deps: Deps = {
        dbService: mockDbService,
        serviceBusConsumer: mockServiceBusConsumer,
      };

      useCase = new GetReadyUseCase(deps);

      await useCase.handle(mockCtx, undefined);

      expect(mockDbService.isHealthy).toHaveBeenCalledTimes(1);
    });

    it('should check service bus health', async () => {
      mockDbService.isHealthy.mockResolvedValue(true);
      mockServiceBusConsumer.healthCheck.mockReturnValue({
        healthy: true,
        started: true,
        connected: true,
        receiverActive: true,
      });

      const deps: Deps = {
        dbService: mockDbService,
        serviceBusConsumer: mockServiceBusConsumer,
      };

      useCase = new GetReadyUseCase(deps);

      await useCase.handle(mockCtx, undefined);

      expect(mockServiceBusConsumer.healthCheck).toHaveBeenCalledTimes(1);
    });
  });

  describe('Database Issues', () => {
    it('should return not ready when database is unhealthy', async () => {
      mockDbService.isHealthy.mockResolvedValue(false);
      mockServiceBusConsumer.healthCheck.mockReturnValue({
        healthy: true,
        started: true,
        connected: true,
        receiverActive: true,
      });

      const deps: Deps = {
        dbService: mockDbService,
        serviceBusConsumer: mockServiceBusConsumer,
      };

      useCase = new GetReadyUseCase(deps);

      const result = await useCase.handle(mockCtx, undefined);

      expect(result.ready).toBe(false);
      expect(result.checks.database).toBe('unhealthy');
      expect(result.checks.serviceBus).toBe('healthy');
    });

    it('should log error when database health check reports unhealthy', async () => {
      mockDbService.isHealthy.mockResolvedValue(false);
      mockServiceBusConsumer.healthCheck.mockReturnValue({
        healthy: true,
        started: true,
        connected: true,
        receiverActive: true,
      });

      const deps: Deps = {
        dbService: mockDbService,
        serviceBusConsumer: mockServiceBusConsumer,
      };

      useCase = new GetReadyUseCase(deps);

      await useCase.handle(mockCtx, undefined);

      expect(mockCtx.logger.error).toHaveBeenCalledWith('Database health check reported unhealthy');
    });

    it('should return not ready when database health check throws error', async () => {
      mockDbService.isHealthy.mockRejectedValue(new Error('Database connection failed'));
      mockServiceBusConsumer.healthCheck.mockReturnValue({
        healthy: true,
        started: true,
        connected: true,
        receiverActive: true,
      });

      const deps: Deps = {
        dbService: mockDbService,
        serviceBusConsumer: mockServiceBusConsumer,
      };

      useCase = new GetReadyUseCase(deps);

      const result = await useCase.handle(mockCtx, undefined);

      expect(result.ready).toBe(false);
      expect(result.checks.database).toBe('unhealthy');
    });

    it('should log error when database health check throws', async () => {
      const error = new Error('Database connection failed');
      mockDbService.isHealthy.mockRejectedValue(error);
      mockServiceBusConsumer.healthCheck.mockReturnValue({
        healthy: true,
        started: true,
        connected: true,
        receiverActive: true,
      });

      const deps: Deps = {
        dbService: mockDbService,
        serviceBusConsumer: mockServiceBusConsumer,
      };

      useCase = new GetReadyUseCase(deps);

      await useCase.handle(mockCtx, undefined);

      expect(mockCtx.logger.error).toHaveBeenCalledWith('Database health check failed', { error });
    });
  });

  describe('Service Bus Issues', () => {
    it('should return not ready when service bus is unhealthy', async () => {
      mockDbService.isHealthy.mockResolvedValue(true);
      mockServiceBusConsumer.healthCheck.mockReturnValue({
        healthy: false,
        started: true,
        connected: false,
        receiverActive: false,
      });

      const deps: Deps = {
        dbService: mockDbService,
        serviceBusConsumer: mockServiceBusConsumer,
      };

      useCase = new GetReadyUseCase(deps);

      const result = await useCase.handle(mockCtx, undefined);

      expect(result.ready).toBe(false);
      expect(result.checks.database).toBe('healthy');
      expect(result.checks.serviceBus).toBe('unhealthy');
    });

    it('should log error when service bus health check reports unhealthy', async () => {
      mockDbService.isHealthy.mockResolvedValue(true);
      mockServiceBusConsumer.healthCheck.mockReturnValue({
        healthy: false,
        started: true,
        connected: false,
        receiverActive: false,
      });

      const deps: Deps = {
        dbService: mockDbService,
        serviceBusConsumer: mockServiceBusConsumer,
      };

      useCase = new GetReadyUseCase(deps);

      await useCase.handle(mockCtx, undefined);

      expect(mockCtx.logger.error).toHaveBeenCalledWith('Service Bus health check reported unhealthy');
    });

    it('should return not ready when service bus health check throws error', async () => {
      mockDbService.isHealthy.mockResolvedValue(true);
      mockServiceBusConsumer.healthCheck.mockImplementation(() => {
        throw new Error('Service Bus connection failed');
      });

      const deps: Deps = {
        dbService: mockDbService,
        serviceBusConsumer: mockServiceBusConsumer,
      };

      useCase = new GetReadyUseCase(deps);

      const result = await useCase.handle(mockCtx, undefined);

      expect(result.ready).toBe(false);
      expect(result.checks.serviceBus).toBe('unhealthy');
    });

    it('should log error when service bus health check throws', async () => {
      const error = new Error('Service Bus connection failed');
      mockDbService.isHealthy.mockResolvedValue(true);
      mockServiceBusConsumer.healthCheck.mockImplementation(() => {
        throw error;
      });

      const deps: Deps = {
        dbService: mockDbService,
        serviceBusConsumer: mockServiceBusConsumer,
      };

      useCase = new GetReadyUseCase(deps);

      await useCase.handle(mockCtx, undefined);

      expect(mockCtx.logger.error).toHaveBeenCalledWith('Service Bus health check failed', { error });
    });

    it('should work without service bus consumer (optional dependency)', async () => {
      mockDbService.isHealthy.mockResolvedValue(true);

      const deps: Deps = {
        dbService: mockDbService,
        serviceBusConsumer: undefined,
      };

      useCase = new GetReadyUseCase(deps);

      const result = await useCase.handle(mockCtx, undefined);

      expect(result.ready).toBe(true);
      expect(result.checks.database).toBe('healthy');
      expect(result.checks.serviceBus).toBe('healthy');
    });
  });

  describe('Multiple Services Unhealthy', () => {
    it('should return not ready when both database and service bus are unhealthy', async () => {
      mockDbService.isHealthy.mockResolvedValue(false);
      mockServiceBusConsumer.healthCheck.mockReturnValue({
        healthy: false,
        started: false,
        connected: false,
        receiverActive: false,
      });

      const deps: Deps = {
        dbService: mockDbService,
        serviceBusConsumer: mockServiceBusConsumer,
      };

      useCase = new GetReadyUseCase(deps);

      const result = await useCase.handle(mockCtx, undefined);

      expect(result.ready).toBe(false);
      expect(result.checks.database).toBe('unhealthy');
      expect(result.checks.serviceBus).toBe('unhealthy');
    });

    it('should log errors for all unhealthy services', async () => {
      mockDbService.isHealthy.mockResolvedValue(false);
      mockServiceBusConsumer.healthCheck.mockReturnValue({
        healthy: false,
        started: false,
        connected: false,
        receiverActive: false,
      });

      const deps: Deps = {
        dbService: mockDbService,
        serviceBusConsumer: mockServiceBusConsumer,
      };

      useCase = new GetReadyUseCase(deps);

      await useCase.handle(mockCtx, undefined);

      expect(mockCtx.logger.error).toHaveBeenCalledWith('Database health check reported unhealthy');
      expect(mockCtx.logger.error).toHaveBeenCalledWith('Service Bus health check reported unhealthy');
    });
  });

  describe('Use Case Key', () => {
    it('should have correct key', () => {
      const deps: Deps = {
        dbService: mockDbService,
        serviceBusConsumer: mockServiceBusConsumer,
      };

      useCase = new GetReadyUseCase(deps);

      expect(useCase.key).toBe('health.getReady');
    });
  });
});
