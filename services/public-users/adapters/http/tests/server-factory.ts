import { errorHandlerPlugin } from '@intterra/http';
import type { FastifyInstance } from 'fastify';
import Fastify from 'fastify';
import type { TypeBoxTypeProvider } from '@fastify/type-provider-typebox';
import type { PublicUsersAPIDIContainer } from 'di';

/** Build fastify test server with plugins relevant to testing */
export function buildFastifyTestServer(): FastifyInstance {
  const fastify = Fastify({
    logger: false, // Disable logging in tests
  }).withTypeProvider<TypeBoxTypeProvider>();

  // Register error handler
  fastify.setErrorHandler(errorHandlerPlugin);

  return fastify;
}

/** Build fastify server with mocked DI container */
export function buildFastifyWithMockDI(
  mockContainer: Partial<PublicUsersAPIDIContainer>,
): FastifyInstance {
  const fastify = buildFastifyTestServer();

  // Mock DI container
  fastify.decorate('diContainer', mockContainer as PublicUsersAPIDIContainer);
  fastify.decorateRequest('diContainer', {
    getter: () => mockContainer as PublicUsersAPIDIContainer,
  });

  return fastify;
}
