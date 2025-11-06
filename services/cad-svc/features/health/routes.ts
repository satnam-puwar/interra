import type { CadDatabase } from '@src/infrastructure/database/database';
import type { FastifyPluginCallback } from 'fastify';
import type { Kysely } from 'kysely';
import { livenessRoute } from './get-liveness/get-liveness.route';

export interface HealthRoutesOptions {
  db: Kysely<CadDatabase>;
}

export const healthRoutes: FastifyPluginCallback<HealthRoutesOptions> = fastify => {
  // Register routes
  fastify.register(livenessRoute);
};
