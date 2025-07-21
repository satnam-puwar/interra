import type { Generated } from 'kysely';

export interface MigrationsTable {
    id: Generated<number>;
    name: string;
    executedAt: Generated<Date>;
}