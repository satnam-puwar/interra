import type { IStorageClient } from '@src/domain/interfaces';
import type { AttachmentDatabase } from '@src/infrastructure/database/database';
import type { FastifyPluginCallback } from 'fastify';
import type { Kysely } from 'kysely';
import { buildHealthRoute } from './get-health/get-health.route';
import { buildLivenessRoute } from './get-liveness/get-liveness.route';
import { buildReadyRoute } from './get-ready/get-ready.route';

export function buildHealthRoutes(
  db: Kysely<AttachmentDatabase>,
  storageClient: IStorageClient,
): FastifyPluginCallback {
  return (fastify, _options, done) => {
    // Register routes
    buildHealthRoute(fastify);
    buildLivenessRoute(fastify);
    buildReadyRoute(fastify, db, storageClient);
    done();
  };
}
