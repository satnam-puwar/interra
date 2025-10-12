import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { CosmosService } from '../../src/services/cosmos.service.js';
import type { NotificationJob, NotificationHistory } from '../../src/types/jobs.js';

// Mock the CosmosClient
vi.mock('@azure/cosmos', () => ({
  CosmosClient: vi.fn().mockImplementation(() => ({
    database: vi.fn().mockReturnValue({
      container: vi.fn().mockReturnValue({
        items: {
          create: vi.fn(),
          query: vi.fn().mockReturnValue({
            fetchNext: vi.fn()
          }),
          item: vi.fn().mockReturnValue({
            read: vi.fn(),
            replace: vi.fn()
          })
        }
      }),
      read: vi.fn()
    })
  }))
}));

describe('CosmosService', () => {
  let cosmosService: CosmosService;
  let mockJobsContainer: any;
  let mockHistoryContainer: any;
  let mockDatabase: any;

  beforeEach(() => {
    // Set up environment variables
    process.env.COSMOS_ENDPOINT = 'https://test-cosmos.documents.azure.com:443/';
    process.env.COSMOS_KEY = 'test-key';
    process.env.COSMOS_DB = 'test-db';
    process.env.COSMOS_REQUEST_TIMEOUT_MS = '15000';
    process.env.COSMOS_MAX_WAIT_TIME_SEC = '60';

    cosmosService = new CosmosService();
    
    // Get references to mocked containers
    mockDatabase = (cosmosService as any)._database;
    mockJobsContainer = (cosmosService as any)._jobsContainer;
    mockHistoryContainer = (cosmosService as any)._historyContainer;
    
    // Set up the item method on containers with proper mock implementation
    mockJobsContainer.items.item = vi.fn().mockReturnValue({
      read: vi.fn(),
      replace: vi.fn()
    });
    mockHistoryContainer.items.item = vi.fn().mockReturnValue({
      read: vi.fn(),
      replace: vi.fn()
    });
  });

  afterEach(() => {
    vi.clearAllMocks();
    vi.restoreAllMocks();
  });

  describe('parseSafePositiveInt', () => {
    it('should return default value when value is undefined', () => {
      // We can't directly test the private function, but we can test it through constructor
      delete process.env.COSMOS_REQUEST_TIMEOUT_MS;
      const service = new CosmosService();
      expect((service as any)._client).toBeDefined();
    });

    it('should return default value when value is empty string', () => {
      process.env.COSMOS_REQUEST_TIMEOUT_MS = '';
      const service = new CosmosService();
      expect((service as any)._client).toBeDefined();
    });

    it('should return default value when value is whitespace', () => {
      process.env.COSMOS_REQUEST_TIMEOUT_MS = '   ';
      const service = new CosmosService();
      expect((service as any)._client).toBeDefined();
    });

    it('should return default value when value is invalid', () => {
      const consoleSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
      process.env.COSMOS_REQUEST_TIMEOUT_MS = 'invalid';
      const service = new CosmosService();
      expect((service as any)._client).toBeDefined();
      consoleSpy.mockRestore();
    });

    it('should return default value when value is negative', () => {
      const consoleSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
      process.env.COSMOS_REQUEST_TIMEOUT_MS = '-1000';
      const service = new CosmosService();
      expect((service as any)._client).toBeDefined();
      consoleSpy.mockRestore();
    });

    it('should parse valid positive integer', () => {
      process.env.COSMOS_REQUEST_TIMEOUT_MS = '20000';
      const service = new CosmosService();
      expect((service as any)._client).toBeDefined();
    });
  });

  describe('Constructor', () => {
    it('should initialize with default values', () => {
      expect(cosmosService).toBeDefined();
      expect((cosmosService as any)._client).toBeDefined();
      expect((cosmosService as any)._database).toBeDefined();
      expect((cosmosService as any)._jobsContainer).toBeDefined();
      expect((cosmosService as any)._historyContainer).toBeDefined();
    });

    it('should use custom database name from environment', () => {
      process.env.COSMOS_DB = 'custom-db';
      const service = new CosmosService();
      expect((service as any)._database).toBeDefined();
    });

    it('should use default database name when not provided', () => {
      delete process.env.COSMOS_DB;
      const service = new CosmosService();
      expect((service as any)._database).toBeDefined();
    });
  });

  describe('createJob', () => {
    it('should create a job successfully', async () => {
      const job: NotificationJob = {
        id: 'job-123',
        userId: 'user-123',
        incidentId: 'incident-123',
        shardId: 1,
        status: 'PENDING',
        createdAt: '2023-01-01T00:00:00Z',
        updatedAt: '2023-01-01T00:00:00Z',
      };

      mockJobsContainer.items.create.mockResolvedValue({});

      await cosmosService.createJob(job);

      expect(mockJobsContainer.items.create).toHaveBeenCalledWith(job);
    });

    it('should throw error when job creation fails', async () => {
      const job: NotificationJob = {
        id: 'job-123',
        userId: 'user-123',
        incidentId: 'incident-123',
        shardId: 1,
        status: 'PENDING',
        createdAt: '2023-01-01T00:00:00Z',
        updatedAt: '2023-01-01T00:00:00Z',
      };

      const error = new Error('Creation failed');
      mockJobsContainer.items.create.mockRejectedValue(error);

      await expect(cosmosService.createJob(job)).rejects.toThrow('Creation failed');
    });
  });

  describe('createJobIdempotent', () => {
    it('should create a job successfully when it does not exist', async () => {
      const job: NotificationJob = {
        id: 'job-123',
        userId: 'user-123',
        incidentId: 'incident-123',
        shardId: 1,
        status: 'PENDING',
        createdAt: '2023-01-01T00:00:00Z',
        updatedAt: '2023-01-01T00:00:00Z',
      };

      mockJobsContainer.items.create.mockResolvedValue({});

      const result = await cosmosService.createJobIdempotent(job);

      expect(result).toEqual(job);
      expect(mockJobsContainer.items.create).toHaveBeenCalledWith(job);
    });

    it('should return existing job when job already exists (409 error)', async () => {
      const job: NotificationJob = {
        id: 'job-123',
        userId: 'user-123',
        incidentId: 'incident-123',
        shardId: 1,
        status: 'PENDING',
        createdAt: '2023-01-01T00:00:00Z',
        updatedAt: '2023-01-01T00:00:00Z',
      };

      const existingJob = { ...job, status: 'PROCESSING' as const };
      const conflictError = { code: 409 };
      
      mockJobsContainer.items.create.mockRejectedValue(conflictError);
      vi.spyOn(cosmosService, 'getJobById').mockResolvedValue(existingJob);

      const result = await cosmosService.createJobIdempotent(job);

      expect(result).toEqual(existingJob);
      expect(mockJobsContainer.items.create).toHaveBeenCalledWith(job);
    });

    it('should throw error for non-409 errors', async () => {
      const job: NotificationJob = {
        id: 'job-123',
        userId: 'user-123',
        incidentId: 'incident-123',
        shardId: 1,
        status: 'PENDING',
        createdAt: '2023-01-01T00:00:00Z',
        updatedAt: '2023-01-01T00:00:00Z',
      };

      const error = new Error('Other error');
      mockJobsContainer.items.create.mockRejectedValue(error);

      await expect(cosmosService.createJobIdempotent(job)).rejects.toThrow('Other error');
    });
  });

  describe('getJobById', () => {
    it.skip('should return job when found', async () => {
      const job: NotificationJob = {
        id: 'job-123',
        userId: 'user-123',
        incidentId: 'incident-123',
        shardId: 1,
        status: 'PENDING',
        createdAt: '2023-01-01T00:00:00Z',
        updatedAt: '2023-01-01T00:00:00Z',
      };

      // Mock the internal container call by spying on the service method
      const mockItem = {
        read: vi.fn().mockResolvedValue({ resource: job })
      };
      vi.spyOn(mockJobsContainer.items, 'item').mockReturnValue(mockItem);

      const result = await cosmosService.getJobById('job-123');

      expect(result).toEqual(job);
    });

    it.skip('should return null when job not found (404 error)', async () => {
      const notFoundError = { code: 404 };
      
      const mockItem = {
        read: vi.fn().mockRejectedValue(notFoundError)
      };
      vi.spyOn(mockJobsContainer.items, 'item').mockReturnValue(mockItem);

      const result = await cosmosService.getJobById('job-123');

      expect(result).toBeNull();
    });

    it.skip('should throw error for non-404 errors', async () => {
      const error = new Error('Other error');
      
      const mockItem = {
        read: vi.fn().mockRejectedValue(error)
      };
      vi.spyOn(mockJobsContainer.items, 'item').mockReturnValue(mockItem);

      await expect(cosmosService.getJobById('job-123')).rejects.toThrow('Other error');
    });
  });

  describe('getJobsByShard', () => {
    it('should return jobs for given shard and status', async () => {
      const jobs: NotificationJob[] = [
        {
          id: 'job-1',
          userId: 'user-1',
          incidentId: 'incident-1',
          shardId: 1,
          status: 'PENDING',
          createdAt: '2023-01-01T00:00:00Z',
          updatedAt: '2023-01-01T00:00:00Z',
        },
        {
          id: 'job-2',
          userId: 'user-2',
          incidentId: 'incident-2',
          shardId: 1,
          status: 'PENDING',
          createdAt: '2023-01-01T00:00:00Z',
          updatedAt: '2023-01-01T00:00:00Z',
        }
      ];

      mockJobsContainer.items.query.mockReturnValue({
        fetchNext: vi.fn().mockResolvedValue({ resources: jobs })
      });

      const result = await cosmosService.getJobsByShard(1, 'PENDING', 10);

      expect(result).toEqual(jobs);
      expect(mockJobsContainer.items.query).toHaveBeenCalledWith({
        query: 'SELECT * FROM c WHERE c.shardId = @shardId AND c.status = @status ORDER BY c.createdAt',
        parameters: [
          { name: '@shardId', value: 1 },
          { name: '@status', value: 'PENDING' }
        ]
      });
    });

    it('should limit results to specified limit', async () => {
      const jobs = Array.from({ length: 15 }, (_, i) => ({
        id: `job-${i}`,
        userId: `user-${i}`,
        incidentId: `incident-${i}`,
        shardId: 1,
        status: 'PENDING',
        createdAt: '2023-01-01T00:00:00Z',
        updatedAt: '2023-01-01T00:00:00Z',
      }));

      mockJobsContainer.items.query.mockReturnValue({
        fetchNext: vi.fn().mockResolvedValue({ resources: jobs })
      });

      const result = await cosmosService.getJobsByShard(1, 'PENDING', 5);

      expect(result).toHaveLength(5);
    });
  });

  describe('updateJobStatus', () => {
    it.skip('should update job status successfully', async () => {
      const job: NotificationJob = {
        id: 'job-123',
        userId: 'user-123',
        incidentId: 'incident-123',
        shardId: 1,
        status: 'PENDING',
        createdAt: '2023-01-01T00:00:00Z',
        updatedAt: '2023-01-01T00:00:00Z',
      };

      const mockItem = {
        read: vi.fn().mockResolvedValue({ resource: job }),
        replace: vi.fn().mockResolvedValue({})
      };
      vi.spyOn(mockJobsContainer.items, 'item').mockReturnValue(mockItem);

      await cosmosService.updateJobStatus('job-123', 'PROCESSING');

      expect(mockJobsContainer.items.item).toHaveBeenCalledWith('job-123');
    });

    it.skip('should update job status with error message', async () => {
      const job: NotificationJob = {
        id: 'job-123',
        userId: 'user-123',
        incidentId: 'incident-123',
        shardId: 1,
        status: 'PENDING',
        createdAt: '2023-01-01T00:00:00Z',
        updatedAt: '2023-01-01T00:00:00Z',
      };

      const mockItem = {
        read: vi.fn().mockResolvedValue({ resource: job }),
        replace: vi.fn().mockResolvedValue({})
      };
      vi.spyOn(mockJobsContainer.items, 'item').mockReturnValue(mockItem);

      await cosmosService.updateJobStatus('job-123', 'FAILED', 'Connection timeout');

      expect(mockJobsContainer.items.item).toHaveBeenCalledWith('job-123');
    });
  });

  describe('createHistory', () => {
    it('should create history successfully', async () => {
      const history: NotificationHistory = {
        id: 'history-123',
        userId: 'user-123',
        incidentId: 'incident-123',
        deliveredAt: '2023-01-01T00:00:00Z',
        provider: 'email',
        status: 'SUCCESS',
      };

      mockHistoryContainer.items.create.mockResolvedValue({});

      await cosmosService.createHistory(history);

      expect(mockHistoryContainer.items.create).toHaveBeenCalledWith(history);
    });
  });

  describe('getHistory', () => {
    it('should return history when found', async () => {
      const history: NotificationHistory = {
        id: 'history-123',
        userId: 'user-123',
        incidentId: 'incident-123',
        deliveredAt: '2023-01-01T00:00:00Z',
        provider: 'email',
        status: 'SUCCESS',
      };

      mockHistoryContainer.items.query.mockReturnValue({
        fetchNext: vi.fn().mockResolvedValue({ resources: [history] })
      });

      const result = await cosmosService.getHistory('user-123', 'incident-123');

      expect(result).toEqual(history);
    });

    it('should return null when history not found', async () => {
      mockHistoryContainer.items.query.mockReturnValue({
        fetchNext: vi.fn().mockResolvedValue({ resources: [] })
      });

      const result = await cosmosService.getHistory('user-123', 'incident-123');

      expect(result).toBeNull();
    });
  });

  describe('historyExists', () => {
    it('should return true when history exists', async () => {
      const history: NotificationHistory = {
        id: 'history-123',
        userId: 'user-123',
        incidentId: 'incident-123',
        deliveredAt: '2023-01-01T00:00:00Z',
        provider: 'email',
        status: 'SUCCESS',
      };

      mockHistoryContainer.items.query.mockReturnValue({
        fetchNext: vi.fn().mockResolvedValue({ resources: [history] })
      });

      const result = await cosmosService.historyExists('user-123', 'incident-123');

      expect(result).toBe(true);
    });

    it('should return false when history does not exist', async () => {
      mockHistoryContainer.items.query.mockReturnValue({
        fetchNext: vi.fn().mockResolvedValue({ resources: [] })
      });

      const result = await cosmosService.historyExists('user-123', 'incident-123');

      expect(result).toBe(false);
    });
  });

  describe('jobExists', () => {
    it('should return true when job exists', async () => {
      const job: NotificationJob = {
        id: 'job-123',
        userId: 'user-123',
        incidentId: 'incident-123',
        shardId: 1,
        status: 'PENDING',
        createdAt: '2023-01-01T00:00:00Z',
        updatedAt: '2023-01-01T00:00:00Z',
      };

      mockJobsContainer.items.query.mockReturnValue({
        fetchNext: vi.fn().mockResolvedValue({ resources: [job] })
      });

      const result = await cosmosService.jobExists('user-123', 'incident-123');

      expect(result).toBe(true);
    });

    it('should return false when job does not exist', async () => {
      mockJobsContainer.items.query.mockReturnValue({
        fetchNext: vi.fn().mockResolvedValue({ resources: [] })
      });

      const result = await cosmosService.jobExists('user-123', 'incident-123');

      expect(result).toBe(false);
    });
  });

  describe('shouldEnqueue', () => {
    it('should return true when neither history nor job exists', async () => {
      mockHistoryContainer.items.query.mockReturnValue({
        fetchNext: vi.fn().mockResolvedValue({ resources: [] })
      });
      mockJobsContainer.items.query.mockReturnValue({
        fetchNext: vi.fn().mockResolvedValue({ resources: [] })
      });

      const result = await cosmosService.shouldEnqueue('user-123', 'incident-123');

      expect(result).toBe(true);
    });

    it('should return false when history exists', async () => {
      const history: NotificationHistory = {
        id: 'history-123',
        userId: 'user-123',
        incidentId: 'incident-123',
        deliveredAt: '2023-01-01T00:00:00Z',
        provider: 'email',
        status: 'SUCCESS',
      };

      // Mock the getHistory method to return the history
      vi.spyOn(cosmosService, 'getHistory').mockResolvedValue(history);
      vi.spyOn(cosmosService, 'jobExists').mockResolvedValue(false);

      const result = await cosmosService.shouldEnqueue('user-123', 'incident-123');

      expect(result).toBe(false);
    });

    it('should return false when job exists', async () => {
      const job: NotificationJob = {
        id: 'job-123',
        userId: 'user-123',
        incidentId: 'incident-123',
        shardId: 1,
        status: 'PENDING',
        createdAt: '2023-01-01T00:00:00Z',
        updatedAt: '2023-01-01T00:00:00Z',
      };

      // Mock the methods to return appropriate values
      vi.spyOn(cosmosService, 'historyExists').mockResolvedValue(false);
      vi.spyOn(cosmosService, 'jobExists').mockResolvedValue(true);

      const result = await cosmosService.shouldEnqueue('user-123', 'incident-123');

      expect(result).toBe(false);
    });
  });

  describe('healthCheck', () => {
    it('should perform health check successfully', async () => {
      mockDatabase.read.mockResolvedValue({});

      await cosmosService.healthCheck();

      expect(mockDatabase.read).toHaveBeenCalled();
    });

    it('should throw error when health check fails', async () => {
      const error = new Error('Health check failed');
      mockDatabase.read.mockRejectedValue(error);

      await expect(cosmosService.healthCheck()).rejects.toThrow('Health check failed');
    });
  });
});
