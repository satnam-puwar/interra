import { describe, it, expect } from 'vitest';
import { CosmosService } from './cosmos.service';

// This keeps the existing tests colocated with the implementation in infrastructure
describe('CosmosService', () => {
  it('constructs with defaults', () => {
    const svc = new CosmosService('http://localhost', 'key', 'cosnodb-pub');
    expect(svc).toBeDefined();
  });
});
