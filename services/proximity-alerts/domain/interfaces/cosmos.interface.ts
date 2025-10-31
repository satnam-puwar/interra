import type { CosmosDatabaseOperations } from '@domain/types/cosmos';

export interface ICosmosService {
  getDatabase(): CosmosDatabaseOperations;
  healthCheck(): Promise<void>;
  verifyInfrastructure(): Promise<void>;
}
