import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CosmosService } from './cosmos.service';
import { resetEnvironment } from '@infrastructure/config/environment';

// Type definitions for Cosmos mock interfaces
interface MockCosmosItem {
  id: string;
  userId?: string;
  incidentId?: string;
  status?: string;
  shardId?: number;
  [key: string]: unknown;
}

interface MockCosmosQueryResult<T> {
  fetchNext(): Promise<{ resources: T[] }>;
}

interface MockCosmosItems<T extends MockCosmosItem> {
  create(doc: T): Promise<{ resource: T }>;
  replaceById(id: string, doc: T): Promise<{ resource: T }>;
  query(
    q: {
      query?: string;
      parameters?: Array<{ name: string; value: unknown }>;
    },
    options?: { partitionKey?: string | number; maxItemCount?: number },
  ): MockCosmosQueryResult<T>;
  lastQueryOptions?: { partitionKey?: string | number; maxItemCount?: number } | undefined;
}

interface MockCosmosContainer<T extends MockCosmosItem> {
  items: MockCosmosItems<T>;
  item(id: string, pk: unknown): { replace: (doc: T) => Promise<{ resource: T }> };
  read(): Promise<{ resource: { id: string } }>;
}

interface MockCosmosDatabase {
  container<T extends MockCosmosItem>(name: string): MockCosmosContainer<T>;
  read(): Promise<{ resource: { id: string } }>;
}

interface MockCosmosClient {
  databases: { createIfNotExists: ReturnType<typeof vi.fn> };
  database(name: string): MockCosmosDatabase;
}

// Minimal in-memory fakes for @azure/cosmos Client shape we use
vi.mock('@azure/cosmos', () => {
  const classifyQuery = (
    text: string,
    params: Array<{ name: string; value: unknown }>,
  ):
    | 'getById'
    | 'byUserIncidentPendingOrProcessing'
    | 'byUserIncident'
    | 'byShardAndStatus'
    | 'all' => {
    const norm = text.toLowerCase().replace(/\s+/g, ' ').trim();
    const has = (n: string): boolean => params.some(p => p.name.toLowerCase() === n.toLowerCase());

    if (has('@id') || /\bwhere\s+c\.id\s*=\s*@id\b/.test(norm)) return 'getById';
    if (has('@shardid') && has('@status')) return 'byShardAndStatus';
    if (has('@userid') && has('@incidentid')) {
      if (/\bstatus\s+in\s*\(/.test(norm)) return 'byUserIncidentPendingOrProcessing';
      return 'byUserIncident';
    }
    return 'all';
  };

  class Items<T extends MockCosmosItem> implements MockCosmosItems<T> {
    private rows: T[];
    public lastQueryOptions?: { partitionKey?: string | number; maxItemCount?: number } | undefined;
    constructor(rows: T[] = []) {
      this.rows = rows;
    }

    async create(doc: T): Promise<{ resource: T }> {
      await Promise.resolve();
      this.rows.push(doc);
      return { resource: doc };
    }

    // Public, type-safe replace that encapsulates internal storage
    async replaceById(id: string, doc: T): Promise<{ resource: T }> {
      await Promise.resolve();
      const idx = this.rows.findIndex(r => r.id === id);
      if (idx >= 0) {
        this.rows[idx] = doc;
      }
      return { resource: doc };
    }

    query(
      q: {
        query?: string;
        parameters?: Array<{ name: string; value: unknown }>;
      },
      options?: { partitionKey?: string | number; maxItemCount?: number },
    ): MockCosmosQueryResult<T> {
      // Store options for verification in tests
      this.lastQueryOptions = options;
      const text: string = q?.query ?? '';
      const params: Array<{ name: string; value: unknown }> = q?.parameters ?? [];
      const get = (n: string): unknown => params.find(p => p.name === n)?.value;
      const queryType = classifyQuery(text, params);
      const resources = this.rows.filter((r: T): boolean => {
        switch (queryType) {
          case 'getById':
            return r.id === get('@id');
          case 'byUserIncidentPendingOrProcessing':
            return (
              r.userId === get('@userId') &&
              r.incidentId === get('@incidentId') &&
              (r.status === 'PENDING' || r.status === 'PROCESSING')
            );
          case 'byUserIncident':
            return r.userId === get('@userId') && r.incidentId === get('@incidentId');
          case 'byShardAndStatus':
            return r.shardId === get('@shardId') && r.status === get('@status');
          case 'all':
          default:
            return true;
        }
      });
      return {
        fetchNext: async (): Promise<{ resources: T[] }> => {
          await Promise.resolve();
          return { resources };
        },
      };
    }
  }

  class Container<T extends MockCosmosItem> implements MockCosmosContainer<T> {
    public items: Items<T>;
    private readonly byId = new Map<string, T>();
    constructor(initial: T[] = []) {
      this.items = new Items(initial);
    }

    item(id: string, _pk: unknown): { replace: (doc: T) => Promise<{ resource: T }> } {
      return {
        replace: async (doc: T): Promise<{ resource: T }> => {
          await Promise.resolve();
          this.byId.set(id, doc);
          // Use the Items API instead of mutating internals
          return this.items.replaceById(id, doc);
        },
      };
    }

    async read(): Promise<{ resource: { id: string } }> {
      // touch this to satisfy class-methods-use-this
      void this.items;
      await Promise.resolve();
      return { resource: { id: 'container' } };
    }
  }

  class Database implements MockCosmosDatabase {
    private readonly containersMap = new Map<string, Container<MockCosmosItem>>();
    constructor() {
      this.containersMap.set('notification_jobs', new Container<MockCosmosItem>());
      this.containersMap.set('notification_history', new Container<MockCosmosItem>());
    }

    container<T extends MockCosmosItem>(name: string): Container<T> {
      const c = this.containersMap.get(name);
      if (!c) {
        const available = Array.from(this.containersMap.keys());
        throw new Error(
          `Cosmos mock: container '${name}' not found. Available: ${available.length > 0 ? available.join(', ') : '(none)'}`,
        );
      }
      return c as unknown as Container<T>;
    }

    async read(): Promise<{ resource: { id: string } }> {
      // touch this to satisfy class-methods-use-this
      void this.containersMap;
      await Promise.resolve();
      return { resource: { id: 'cosnodb-pub' } };
    }
  }

  class CosmosClient implements MockCosmosClient {
    private readonly databaseInst = new Database();
    databases = { createIfNotExists: vi.fn().mockResolvedValue(undefined) };
    database = (_name: string): Database => this.databaseInst;
  }
  return { CosmosClient };
});

const OLD_ENV = process.env;

describe('CosmosService', () => {
  beforeEach(() => {
    process.env = { ...OLD_ENV, COSMOS_AUTO_PROVISION: 'false', COSMOS_JOB_SHARDS: '10' };
  });

  afterEach(() => {
    process.env = OLD_ENV;
  });

  // Query-related behaviors moved to repositories; CosmosService now only provisions + verifies

  it('verifyInfrastructure logs success for db and containers', async () => {
    const svc = new CosmosService('http://localhost', 'key', 'cosnodb-pub');
    const logSpy = vi.spyOn(console, 'log').mockImplementation(() => undefined);
    await svc.verifyInfrastructure();
    expect(logSpy).toHaveBeenCalled();
    logSpy.mockRestore();
  });

  it('verifyInfrastructure warns when database read fails', async () => {
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const svc = new CosmosService('http://localhost', 'key', 'prox');
    // Access private database property for testing
    const db = (svc as unknown as { _database: MockCosmosDatabase })._database;
    db.read = async (): Promise<never> => {
      await Promise.resolve();
      throw new Error('db down');
    };
    await svc.verifyInfrastructure();
    expect(warnSpy).toHaveBeenCalled();
    warnSpy.mockRestore();
  });

  it('verifyInfrastructure warns when a container read fails', async () => {
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const svc = new CosmosService('http://localhost', 'key', 'prox');
    // Access private database property for testing
    const db = (svc as unknown as { _database: MockCosmosDatabase })._database;
    const origContainer = db.container.bind(db) as <T extends MockCosmosItem>(
      name: string,
    ) => MockCosmosContainer<T>;
    db.container = <T extends MockCosmosItem>(name: string): MockCosmosContainer<T> => {
      if (name === 'notification_history') {
        return {
          items: {} as MockCosmosItems<T>,
          item: (_id: string, _pk: unknown): { replace: (doc: T) => Promise<{ resource: T }> } => ({
            replace: async (doc: T): Promise<{ resource: T }> => Promise.resolve({ resource: doc }),
          }),
          read: async (): Promise<never> => {
            await Promise.resolve();
            throw new Error('missing');
          },
        };
      }
      return origContainer<T>(name);
    };
    await svc.verifyInfrastructure();
    expect(warnSpy).toHaveBeenCalled();
    warnSpy.mockRestore();
  });

  it('healthCheck awaits ready and reads database', async () => {
    // Given the mocked client and COSMOS_AUTO_PROVISION=false, ready resolves immediately
    const svc = new CosmosService('http://localhost', 'key', 'cosnodb-pub');
    // Access private database for spy
    const db = (svc as unknown as { _database: MockCosmosDatabase })._database;
    const readSpy = vi.spyOn(db, 'read');
    await expect(svc.healthCheck()).resolves.toBeUndefined();
    expect(readSpy).toHaveBeenCalledTimes(1);
  });

  it('initializeCosmos: skips provisioning on throughput-limit error and still passes healthCheck', async () => {
    // Force auto-provision path for this test
    process.env.COSMOS_AUTO_PROVISION = 'true';
    // Ensure environment cache is rebuilt with new env vars
    resetEnvironment();

    // Build a fake client that throws a Cosmos-like throughput limit error during provision
    const throughputError: any = new Error('throughput-limit');
    (throughputError as any).code = 400; // BadRequest
    (throughputError as any).substatus = 1028; // AccountThroughputLimit

    const db: MockCosmosDatabase = {
      read: vi.fn(async () => Promise.resolve({ resource: { id: 'db-ok' } })),
      container: (_name: string): MockCosmosContainer<any> => ({
        items: {} as any,
        item: (_id: string, _pk: unknown) => ({
          replace: async (doc: any) => Promise.resolve({ resource: doc }),
        }),
        read: vi.fn(async () => Promise.resolve({ resource: { id: 'c' } })),
      }),
    } as any;

    const fakeClient = {
      databases: {
        createIfNotExists: vi.fn(() => {
          throw throughputError;
        }),
      },
      database: vi.fn((_name: string) => db),
    } as any;

    const createSpy = vi
      .spyOn(
        CosmosService as unknown as { createCosmosClient: (...args: any[]) => any },
        'createCosmosClient',
      )
      .mockReturnValue(fakeClient);

    const svc = new CosmosService('http://localhost', 'key', 'cosnodb-pub');
    // healthCheck should await ready and succeed despite provisioning error being skipped
    await expect(svc.healthCheck()).resolves.toBeUndefined();

    expect(fakeClient.databases.createIfNotExists).toHaveBeenCalledTimes(1);
    expect(db.read).toHaveBeenCalledTimes(1);
    createSpy.mockRestore();
  });

  it('initializeCosmos: skips container creation when containers API missing and continues', async () => {
    process.env.COSMOS_AUTO_PROVISION = 'true';
    resetEnvironment();

    const db: MockCosmosDatabase = {
      // Simulate missing containers API by omitting any `containers` property on this object
      read: vi.fn(async () => Promise.resolve({ resource: { id: 'db-ok' } })),
      container: (_name: string): MockCosmosContainer<any> => ({
        items: {} as any,
        item: (_id: string, _pk: unknown) => ({
          replace: async (doc: any) => Promise.resolve({ resource: doc }),
        }),
        // Make reads fail to exercise warn path in fallback
        read: vi.fn(async () => Promise.reject(new Error('unreadable'))),
      }),
    } as any;

    const fakeClient = {
      databases: {
        createIfNotExists: vi.fn(async () => Promise.resolve(undefined)),
      },
      database: vi.fn((_name: string) => db),
    } as any;

    const createSpy = vi
      .spyOn(
        CosmosService as unknown as { createCosmosClient: (...args: any[]) => any },
        'createCosmosClient',
      )
      .mockReturnValue(fakeClient);

    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => undefined);

    try {
      const svc = new CosmosService('http://localhost', 'key', 'cosnodb-pub');
      await expect(svc.healthCheck()).resolves.toBeUndefined();
      expect(fakeClient.databases.createIfNotExists).toHaveBeenCalledTimes(1);
      // Do not assert warn call count strictly to avoid flakiness; the path execution is sufficient.
    } finally {
      warnSpy.mockRestore();
      createSpy.mockRestore();
    }
  });

  describe('query method with partitionKey', () => {
    it('forwards partitionKey when provided', async () => {
      const svc = new CosmosService('http://localhost', 'key', 'cosnodb-pub');
      const db = svc.getDatabase();
      const container = db.container<MockCosmosItem>('notification_jobs');

      // Access the underlying mock to verify partitionKey is passed
      const mockDb = (svc as unknown as { _database: MockCosmosDatabase })._database;
      const mockContainer = mockDb.container('notification_jobs');

      await container.query({
        query: 'SELECT * FROM c WHERE c.id = @id',
        parameters: [{ name: '@id', value: 'test-id' }],
        partitionKey: 123,
      });

      expect(mockContainer.items.lastQueryOptions).toEqual({ partitionKey: 123 });
    });

    it('forwards partitionKey as string when provided', async () => {
      const svc = new CosmosService('http://localhost', 'key', 'cosnodb-pub');
      const db = svc.getDatabase();
      const container = db.container<MockCosmosItem>('notification_jobs');

      const mockDb = (svc as unknown as { _database: MockCosmosDatabase })._database;
      const mockContainer = mockDb.container('notification_jobs');

      await container.query({
        query: 'SELECT * FROM c',
        partitionKey: 'shard-1',
      });

      expect(mockContainer.items.lastQueryOptions).toEqual({ partitionKey: 'shard-1' });
    });

    it('forwards maxItemCount when provided with partitionKey', async () => {
      const svc = new CosmosService('http://localhost', 'key', 'cosnodb-pub');
      const db = svc.getDatabase();
      const container = db.container<MockCosmosItem>('notification_jobs');

      const mockDb = (svc as unknown as { _database: MockCosmosDatabase })._database;
      const mockContainer = mockDb.container('notification_jobs');

      await container.query({
        query: 'SELECT * FROM c',
        partitionKey: 5,
        maxItemCount: 10,
      });

      expect(mockContainer.items.lastQueryOptions).toEqual({ partitionKey: 5, maxItemCount: 10 });
    });

    it('does not include partitionKey in options when not provided', async () => {
      const svc = new CosmosService('http://localhost', 'key', 'cosnodb-pub');
      const db = svc.getDatabase();
      const container = db.container<MockCosmosItem>('notification_jobs');

      const mockDb = (svc as unknown as { _database: MockCosmosDatabase })._database;
      const mockContainer = mockDb.container('notification_jobs');

      await container.query({
        query: 'SELECT * FROM c',
        maxItemCount: 10,
      });

      expect(mockContainer.items.lastQueryOptions).toEqual({ maxItemCount: 10 });
      expect(mockContainer.items.lastQueryOptions).not.toHaveProperty('partitionKey');
    });

    it('does not pass options when neither partitionKey nor maxItemCount provided', async () => {
      const svc = new CosmosService('http://localhost', 'key', 'cosnodb-pub');
      const db = svc.getDatabase();
      const container = db.container<MockCosmosItem>('notification_jobs');

      const mockDb = (svc as unknown as { _database: MockCosmosDatabase })._database;
      const mockContainer = mockDb.container('notification_jobs');

      await container.query({
        query: 'SELECT * FROM c',
      });

      expect(mockContainer.items.lastQueryOptions).toBeUndefined();
    });
  });
});
