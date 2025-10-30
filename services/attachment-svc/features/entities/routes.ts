import type { FastifyPluginCallback } from 'fastify';
import { buildGetEntityAttachmentsRoute } from './get-entity-attachments/get-entity-attachments.route';
import type { EntityUseCases } from './use-cases';

export function buildEntityRoutes(useCases: EntityUseCases): FastifyPluginCallback {
  return (fastify, _options, done) => {
    // Register routes
    buildGetEntityAttachmentsRoute(fastify, useCases);
    done();
  };
}
