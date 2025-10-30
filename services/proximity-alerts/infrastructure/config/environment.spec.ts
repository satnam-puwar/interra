import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { loadEnvironment, getEnvironment, resetEnvironment } from './environment';

const OLD_ENV = process.env;

function setBaseEnv(): void {
  process.env = {
    ...OLD_ENV,
    NODE_ENV: 'test',
    LOG_LEVEL: 'debug',
    // Required
    PG_CONNECTION_STRING: 'postgres://user:pass@localhost:5432/prox',
    EH_CONN: 'Endpoint=sb://dummy/;SharedAccessKeyName=d;SharedAccessKey=d',
    // Optional defaults
    EH_LOCATIONS: 'locations-eh',
    EH_INCIDENTS: 'incidents-eh',
  } as NodeJS.ProcessEnv;
}

describe('proximity-alerts environment config', () => {
  beforeEach(() => {
    setBaseEnv();
    resetEnvironment();
  });

  afterEach(() => {
    process.env = OLD_ENV;
    resetEnvironment();
  });

  it('throws if PG_CONNECTION_STRING is missing', () => {
    delete process.env.PG_CONNECTION_STRING;
    expect(() => loadEnvironment()).toThrowError(/PG_CONNECTION_STRING/);
  });

  it('throws if EH_CONN is missing', () => {
    delete process.env.EH_CONN;
    expect(() => loadEnvironment()).toThrowError(/EH_CONN/);
  });

  it('parses cosmos endpoint/key from connection string when endpoint/key missing', () => {
    delete process.env.COSMOS_ENDPOINT;
    delete process.env.COSMOS_KEY;
    process.env.COSMOS_CONNECTION_STRING =
      'AccountEndpoint=https://acct.documents.azure.com:443/;AccountKey=abc123;';

    const cfg = loadEnvironment();
    expect(cfg.cosmosEndpoint).toBe('https://acct.documents.azure.com:443/');
    expect(cfg.cosmosKey).toBe('abc123');
  });

  it('provides defaults for optional values', () => {
    const cfg = loadEnvironment();
    expect(cfg.nodeEnv).toBe('test');
    expect(cfg.logLevel).toBe('debug');
    expect(cfg.incidentsEventHubName).toBe('incidents-eh');
    expect(cfg.locationsEventHubName).toBe('locations-eh');
    expect(cfg.eventHubConsumerGroup).toBe('af2-cg');
    expect(cfg.eventHubMaxBatchSize).toBeGreaterThan(0);
    expect(cfg.eventHubMaxWaitTimeSec).toBeGreaterThanOrEqual(0);
  });

  it('caches getEnvironment() and can be reset', () => {
    const a = getEnvironment();
    const b = getEnvironment();
    expect(a).toBe(b);
    resetEnvironment();
    const c = getEnvironment();
    expect(c).not.toBe(a);
    expect(c.pgConnectionString).toBe(a.pgConnectionString);
  });
});
