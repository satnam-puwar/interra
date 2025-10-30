import type { IStorageClient } from '@src/domain/interfaces';
import type { AttachmentDatabase } from '@src/infrastructure/database/database';
import type { FastifyPluginCallback } from 'fastify';
import type { Kysely } from 'kysely';
import { livenessRoute } from './get-liveness/get-liveness.route';
import { readyRoute } from './get-ready/get-ready.route';

export interface HealthRoutesOptions {
  db: Kysely<AttachmentDatabase>;
  storageClient: IStorageClient;
}

export const healthRoutes: FastifyPluginCallback<HealthRoutesOptions> = (
  fastify,
  options,
  done,
) => {
  // Register routes
  fastify.register(livenessRoute);
  fastify.register(readyRoute, { db: options.db, storageClient: options.storageClient });
  done();
};
