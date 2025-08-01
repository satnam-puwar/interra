/* v8 ignore start */
import { errorHandlerPlugin } from '@intterra/http';
import type { FastifyInstance } from 'fastify';
import Fastify from 'fastify';

/** Build fastify test server with plugins relevant to testing */
export function buildFastifyTestServer(): FastifyInstance {
  const fastify = Fastify();
  fastify.setErrorHandler(errorHandlerPlugin);
  return fastify;
}
