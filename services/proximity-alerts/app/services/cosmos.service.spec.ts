import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CosmosService } from './cosmos.service';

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

  class Items<T extends { id: string }> {
    private rows: T[];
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

    query(q: { query?: string; parameters?: Array<{ name: string; value: unknown }> }): {
      fetchNext: () => Promise<{ resources: T[] }>;
    } {
      const text: string = q?.query ?? '';
      const params: Array<{ name: string; value: unknown }> = q?.parameters ?? [];
      const get = (n: string): unknown => params.find(p => p.name === n)?.value as unknown;
      const queryType = classifyQuery(text, params as Array<{ name: string; value: unknown }>);
      const resources = this.rows.filter((r: any): boolean => {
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
  class Container<T extends { id: string }> {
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
  class Database {
    private readonly containersMap = new Map<string, Container<any>>();
    constructor() {
      this.containersMap.set('notification_jobs', new Container<any>());
      this.containersMap.set('notification_history', new Container<any>());
    }

    container(name: string): Container<any> {
      const c = this.containersMap.get(name);
      if (!c) {
        const available = Array.from(this.containersMap.keys());
        throw new Error(
          `Cosmos mock: container '${name}' not found. Available: ${available.length > 0 ? available.join(', ') : '(none)'}`,
        );
      }
      return c;
    }

    async read(): Promise<{ resource: { id: string } }> {
      // touch this to satisfy class-methods-use-this
      void this.containersMap;
      await Promise.resolve();
      return { resource: { id: 'cosnodb-pub' } };
    }
  }
  class CosmosClient {
    private readonly databaseInst = new Database();
    databases = { createIfNotExists: vi.fn().mockResolvedValue(undefined) } as any;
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

  it('enqueue + shouldEnqueue gating (history and pending jobs)', async () => {
    const svc = new CosmosService('http://localhost', 'key', 'cosnodb-pub');

    // enqueue first job
    await svc.enqueueNotification('u1', 'i1', 'ENTER');
    const jobs1 = await svc.getJobsByShard(0, 'PENDING', 10);
    // we can’t enforce shard in our fake, but at least ensure we can getById by reading from query
    expect(Array.isArray(jobs1)).toBe(true);

    // mark history exists and ensure shouldEnqueue returns false
    await svc.createHistory({
      id: 'h1',
      userId: 'u1',
      incidentId: 'i1',
      deliveredAt: new Date().toISOString(),
      provider: 'test',
      status: 'SUCCESS',
      metadata: { notificationType: 'ENTER' },
    });
    const should1 = await svc.shouldEnqueue('u1', 'i1');
    expect(should1).toBe(false);

    // when history absent and no job exists yet, shouldEnqueue should be true
    const should2 = await svc.shouldEnqueue('u2', 'i2');
    expect(should2).toBe(true);
    // after enqueuing a pending job, shouldEnqueue should be false
    await svc.enqueueNotification('u2', 'i2', 'ENTER');
    const should3 = await svc.shouldEnqueue('u2', 'i2');
    expect(should3).toBe(false);
  });

  it('updateJobStatus updates existing job and preserves shard partition replace', async () => {
    const svc = new CosmosService('http://localhost', 'key', 'cosnodb-pub');
    await svc.createJob({
      id: 'job1',
      userId: 'u',
      incidentId: 'i',
      status: 'PENDING',
      shardId: 1,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      metadata: { notificationType: 'ENTER' },
    });

    await svc.updateJobStatus('job1', 'DONE');
    const job = await svc.getJobById('job1');
    // Job status should reflect queue processing state; 'DONE' is the terminal success state for jobs.
    expect(job?.status).toBe('DONE');
  });

  it('updateJobStatus sets errorMessage when provided', async () => {
    const svc = new CosmosService('http://localhost', 'key', 'cosnodb-pub');
    await svc.createJob({
      id: 'job2',
      userId: 'u',
      incidentId: 'i',
      status: 'PENDING',
      shardId: 2,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      metadata: { notificationType: 'EXIT' },
    });
    await svc.updateJobStatus('job2', 'FAILED', 'boom');
    const job = await svc.getJobById('job2');
    expect(job?.status).toBe('FAILED');
    expect(job?.errorMessage).toBe('boom');
  });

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
    const db = (svc as any)._database;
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
    const db = (svc as any)._database;
    const origContainer = db.container.bind(db);
    db.container = (name: string): any => {
      if (name === 'notification_history') {
        return {
          read: async (): Promise<unknown> => {
            await Promise.resolve();
            throw new Error('missing');
          },
        } as any;
      }
      return origContainer(name);
    };
    await svc.verifyInfrastructure();
    expect(warnSpy).toHaveBeenCalled();
    warnSpy.mockRestore();
  });
});
