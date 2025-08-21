import type { Generated } from 'kysely';

export interface MigrationsTable {
  id: Generated<number>;
  name: string;
  executed_at: Generated<Date>;
}
