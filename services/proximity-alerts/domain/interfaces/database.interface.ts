import type { ProximityDatabase } from '@infrastructure/database';
import type { Kysely } from 'kysely';

export interface IDatabaseService {
  readonly db: Kysely<ProximityDatabase>;
  readonly readDb: Kysely<ProximityDatabase>;
  healthCheck(): Promise<boolean>;
  close(): Promise<void>;
}
