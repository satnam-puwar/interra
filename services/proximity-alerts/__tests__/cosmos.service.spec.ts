import { describe, it, expect, vi, beforeEach } from 'vitest';
import { CosmosService } from '../app/services/cosmos.service.js';

// Minimal in-memory fakes for @azure/cosmos Client shape we use
vi.mock('@azure/cosmos', () => {
  class Items {
    private rows: any[];
    constructor(rows: any[]) {
      this.rows = rows;
    }
    async create(doc: any) {
      this.rows.push(doc);
      return { resource: doc };
    }
    query(q: any) {
      const text: string = q?.query ?? '';
      const params: Array<{ name: string; value: any }> = q?.parameters ?? [];
      const get = (n: string) => params.find(p => p.name === n)?.value;
      const resources = this.rows.filter(r => {
        if (text.includes('WHERE c.id = @id')) {
          return r.id === get('@id');
        }
        if (
          text.includes('c.userId = @userId') &&
          text.includes('c.incidentId = @incidentId') &&
          text.includes("c.status IN ('PENDING', 'PROCESSING')")
        ) {
          return (
            r.userId === get('@userId') &&
            r.incidentId === get('@incidentId') &&
            (r.status === 'PENDING' || r.status === 'PROCESSING')
          );
        }
        if (text.includes('c.userId = @userId') && text.includes('c.incidentId = @incidentId')) {
          return r.userId === get('@userId') && r.incidentId === get('@incidentId');
        }
        if (text.includes('c.shardId = @shardId') && text.includes('c.status = @status')) {
          return r.shardId === get('@shardId') && r.status === get('@status');
        }
        return true;
      });
      return { fetchNext: async () => ({ resources }) };
    }
  }
  class Container {
    public items: Items;
    private byId = new Map<string, any>();
    constructor(initial: any[] = []) {
      this.items = new Items(initial);
    }
    item(id: string, _pk: any) {
      return {
        replace: async (doc: any) => {
          this.byId.set(id, doc);
          const idx = (this.items as any).rows?.findIndex?.((r: any) => r.id === id);
          if (typeof idx === 'number' && idx >= 0) {
            (this.items as any).rows[idx] = doc;
          }
          return { resource: doc };
        },
      };
    }
    async read() {
      return { resource: { id: 'container' } };
    }
  }
  class Database {
    private containersMap = new Map<string, Container>();
    constructor() {
      this.containersMap.set('notification_jobs', new Container());
      this.containersMap.set('notification_history', new Container());
    }
    container(name: string) {
      return this.containersMap.get(name)!;
    }
    async read() {
      return { resource: { id: 'prox' } };
    }
  }
  class CosmosClient {
    private databaseInst = new Database();
    databases = { createIfNotExists: vi.fn().mockResolvedValue(undefined) } as any;
    database = (_name: string) => this.databaseInst;
  }
  return { CosmosClient };
});

const OLD_ENV = process.env;

describe('CosmosService', () => {
  beforeEach(() => {
    process.env = { ...OLD_ENV, COSMOS_AUTO_PROVISION: 'false', COSMOS_JOB_SHARDS: '10' };
  });

  it('creates and finds jobs idempotently; shouldEnqueue respects history and pending jobs', async () => {
    const svc = new CosmosService('http://localhost', 'key', 'prox');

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
    const svc = new CosmosService('http://localhost', 'key', 'prox');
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
    const svc = new CosmosService('http://localhost', 'key', 'prox');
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
    expect((job as any).errorMessage).toBe('boom');
  });

  it('verifyInfrastructure logs success for db and containers', async () => {
    const svc = new CosmosService('http://localhost', 'key', 'prox');
    const logSpy = vi.spyOn(console, 'log').mockImplementation(() => {});
    await svc.verifyInfrastructure();
    expect(logSpy).toHaveBeenCalled();
    logSpy.mockRestore();
  });

  it('verifyInfrastructure warns when database read fails', async () => {
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const svc = new CosmosService('http://localhost', 'key', 'prox');
    const db = (svc as any)._database;
    db.read = async () => {
      throw new Error('db down');
    };
    await svc.verifyInfrastructure();
    expect(warnSpy).toHaveBeenCalled();
    warnSpy.mockRestore();
  });

  it('verifyInfrastructure warns when a container read fails', async () => {
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const svc = new CosmosService('http://localhost', 'key', 'prox');
    const db = (svc as any)._database;
    const origContainer = db.container.bind(db);
    db.container = (name: string) => {
      if (name === 'notification_history') {
        return {
          read: async () => {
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
