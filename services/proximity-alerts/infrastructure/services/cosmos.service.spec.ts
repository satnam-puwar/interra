import { describe, it, expect, vi, beforeEach } from 'vitest';
import { CosmosService } from './cosmos.service';

// Mocks for environment
vi.mock('@infrastructure/config/environment', (): any => {
  let env = { logLevel: 'silent', cosmosAutoProvision: false } as any;
  return {
    getEnvironment: (): any => env,
    __setEnv: (e: Record<string, unknown>): void => {
      env = { ...env, ...e };
    },
  };
});

// Minimal types adapter mock
vi.mock('@app/types/cosmos', async (): Promise<any> => {
  const actual: any = await vi.importActual('@app/types/cosmos');
  return {
    ...actual,
    isCosmosError: (e: unknown): boolean =>
      Boolean((e as { __cosmosError?: unknown } | null | undefined)?.__cosmosError),
    isThroughputLimitError: (e: unknown): boolean =>
      Boolean((e as { code?: number } | null | undefined)?.code === 1028),
  };
});

// Mock @azure/cosmos client surface
vi.mock('@azure/cosmos', (): any => {
  const containers: Record<string, any> = {};
  function makeContainer(name: string): any {
    containers[name] ??= {
      read: vi.fn().mockResolvedValue({ resource: { id: name } }),
      items: {
        create: vi.fn().mockResolvedValue({ resource: { ok: true } }),
        query: vi.fn().mockImplementation((_spec: any, _opts?: any) => {
          return {
            fetchNext: vi.fn().mockResolvedValue({ resources: [{ id: 'a' }, { id: 'b' }] }),
          };
        }),
      },
      item: vi.fn().mockImplementation((id: any, _pk?: any) => {
        return {
          read: vi.fn().mockResolvedValue({ resource: { id } }),
          replace: vi.fn().mockResolvedValue({ resource: { id, replaced: true } }),
          delete: vi.fn().mockResolvedValue({}),
        };
      }),
    };
    return containers[name];
  }

  const db = {
    container: vi.fn().mockImplementation((name: string) => makeContainer(name)),
    read: vi.fn().mockResolvedValue({ resource: { id: 'db' } }),
    containers: { createIfNotExists: vi.fn().mockResolvedValue({}) },
  };

  const client = {
    database: vi.fn().mockReturnValue(db),
    databases: { createIfNotExists: vi.fn().mockResolvedValue({}) },
  };

  return { CosmosClient: vi.fn().mockImplementation((_cfg: any) => client) };
});

const envModule = vi.mocked(await import('@infrastructure/config/environment')) as unknown as {
  __setEnv: (e: Record<string, unknown>) => void;
};
const setEnvInternal = envModule.__setEnv;

describe('CosmosService', () => {
  beforeEach(() => {
    setEnvInternal({ cosmosAutoProvision: false });
    vi.clearAllMocks();
  });

  it('constructs with defaults and performs healthCheck/read', async () => {
    const svc = new CosmosService('http://localhost', 'key', 'cosnodb-pub');
    await expect(svc.healthCheck()).resolves.toBeUndefined();
    const db = svc.getDatabase();
    await expect(db.read()).resolves.toEqual({ resource: { id: 'db' } });
  });

  it('auto-provisions when enabled and APIs available', async () => {
    setEnvInternal({ cosmosAutoProvision: true });
    const svc = new CosmosService('http://localhost', 'key', 'cosnodb-pub');
    await svc.verifyInfrastructure();
    const cosmosModule: any = await import('@azure/cosmos');
    const cosmosClient = cosmosModule.CosmosClient;
    const clientInstance = cosmosClient.mock.results.at(-1).value;
    expect(clientInstance.databases.createIfNotExists).toHaveBeenCalled();
    const dbInstance = clientInstance.database.mock.results[0].value;
    expect(dbInstance.containers.createIfNotExists).toHaveBeenCalledTimes(2);
  });

  it('fallbacks when containers API is missing', async () => {
    setEnvInternal({ cosmosAutoProvision: true });
    const cosmosModule: any = await import('@azure/cosmos');
    const svc = new CosmosService('http://localhost', 'key', 'cosnodb-pub');
    const cosmosClient = cosmosModule.CosmosClient;
    const clientInstance = cosmosClient.mock.results.at(-1).value;
    const dbInstance = clientInstance.database.mock.results[0].value;
    dbInstance.containers = undefined;
    await svc.verifyInfrastructure();
    expect(dbInstance.container).toHaveBeenCalledWith('notification_jobs');
    expect(dbInstance.container).toHaveBeenCalledWith('notification_history');
  });

  it('auto-provision warns when db/containers createIfNotExists are unavailable', async () => {
    setEnvInternal({ cosmosAutoProvision: true });
    const cosmosModule: any = await import('@azure/cosmos');
    const svc = new CosmosService('http://localhost', 'key', 'cosnodb-pub');
    const cosmosClient = cosmosModule.CosmosClient;
    const clientInstance = cosmosClient.mock.results.at(-1).value;
    const dbInstance = clientInstance.database.mock.results[0].value;
    clientInstance.databases = {};
    dbInstance.containers = undefined;
    await svc.verifyInfrastructure();
    expect(dbInstance.container).toHaveBeenCalledWith('notification_jobs');
    expect(dbInstance.container).toHaveBeenCalledWith('notification_history');
  });

  it('fallback warns when container read fails', async () => {
    setEnvInternal({ cosmosAutoProvision: true });
    const cosmosModule: any = await import('@azure/cosmos');
    const svc = new CosmosService('http://localhost', 'key', 'cosnodb-pub');
    const cosmosClient = cosmosModule.CosmosClient;
    const clientInstance = cosmosClient.mock.results.at(-1).value;
    const dbInstance = clientInstance.database.mock.results[0].value;
    dbInstance.containers = undefined;
    const nj = dbInstance.container('notification_jobs');
    nj.read.mockRejectedValueOnce({ any: true });
    await svc.verifyInfrastructure();
    expect(nj.read).toHaveBeenCalled();
  });

  it('skips provisioning on throughput limit error', async () => {
    setEnvInternal({ cosmosAutoProvision: true });
    const cosmosModule: any = await import('@azure/cosmos');
    const svc = new CosmosService('http://localhost', 'key', 'cosnodb-pub');
    const cosmosClient = cosmosModule.CosmosClient;
    const clientInstance = cosmosClient.mock.results.at(-1).value;
    const dbInstance = clientInstance.database.mock.results[0].value;
    dbInstance.containers ??= { createIfNotExists: vi.fn() };
    dbInstance.containers.createIfNotExists.mockRejectedValueOnce({
      __cosmosError: true,
      code: 1028,
    });
    await expect(svc.verifyInfrastructure()).resolves.toBeUndefined();
  });

  it('getDatabase adapter supports CRUD and query with options', async () => {
    const svc = new CosmosService('http://localhost', 'key', 'cosnodb-pub');
    const db = svc.getDatabase();
    const c = db.container<any>('notification_jobs');
    await expect(c.create({ id: '1' })).resolves.toEqual({ resource: { ok: true } });
    await expect(c.read('1', 'pk')).resolves.toEqual({ resource: { id: '1' } });
    await expect(c.replace('1', { id: '1', v: 2 }, 'pk')).resolves.toEqual({
      resource: { id: '1', replaced: true },
    });
    await expect(c.delete('1', 'pk')).resolves.toBeUndefined();
    await expect(c.readCrossPartition('1', 'pk')).resolves.toEqual({ resource: { id: '1' } });
    await expect(c.replaceCrossPartition('1', { id: '1' }, 'pk')).resolves.toEqual({
      resource: { id: '1', replaced: true },
    });
    await expect(c.deleteCrossPartition('1', 'pk')).resolves.toBeUndefined();
    await expect(
      c.query({
        query: 'SELECT * FROM c',
        parameters: [{ name: '@p', value: 1 }],
        partitionKey: 'pk',
        maxItemCount: 10,
      }),
    ).resolves.toEqual({ resources: [{ id: 'a' }, { id: 'b' }] });
    await expect(c.query({ query: 'SELECT * FROM c' })).resolves.toEqual({
      resources: [{ id: 'a' }, { id: 'b' }],
    });
  });
});
