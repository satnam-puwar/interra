import { NotFoundError } from '@intterra/errors';
import { errorHandlerPlugin } from '@intterra/http';
import type { FastifyInstance } from 'fastify';
import Fastify from 'fastify';

/** Build fastify test server with plugins relevant to testing */
export function buildFastifyTestServer(): FastifyInstance {
  const fastify = Fastify();
  fastify.setErrorHandler(errorHandlerPlugin);
  fastify.setNotFoundHandler((_request, _reply) => {
    throw new NotFoundError('Route not found');
  });
  return fastify;
}
