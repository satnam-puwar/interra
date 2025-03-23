import type { Knex } from 'knex';

// TODO: update credentials by getting them from config folder
export const knexConfig: Record<string, Knex.Config> = {
  local: {
    client: 'postgresql',
    connection: {
      database: 'core',
      user: 'local-admin',
      password: 'local-dev'
    },
    pool: {
      min: 2,
      max: 10
    }
  }
};
