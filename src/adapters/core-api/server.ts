import type { FastifyInstance } from 'fastify';
import Fastify from 'fastify';
import type { TypeBoxTypeProvider } from '@fastify/type-provider-typebox';
import userRoutes from './routes/userRoutes';
import { createCoreAPIContainer } from '@intterra/config/core-api-container';

export async function buildServer(): Promise<FastifyInstance> {
  const fastify = Fastify({ logger: true }).withTypeProvider<TypeBoxTypeProvider>();

  // Register Swagger and Swagger-UI
  await fastify.register(import('@fastify/swagger'), {
    openapi: {
      openapi: '3.1.0',
      info: {
        title: 'Horizon Core API',
        version: '1.0.0'
      },
    }
  });

  process.env.NODE_ENV !== 'production' && await fastify.register(import('@fastify/swagger-ui'), {
    routePrefix: '/docs',
    uiConfig: {
      docExpansion: 'none',
      deepLinking: false
    }
  });

  // Create DI container
  const diContainer = createCoreAPIContainer();

  // Decorate fastify instance with DI container
  fastify.decorate('coreAPIDIContainer', {
    getter: () => diContainer
  });

  // Decorate request with DI container
  fastify.decorateRequest('coreAPIDIContainer', {
    getter: () => diContainer
  });

  // Register routes
  fastify.register(userRoutes, { prefix: '/users' });

  // Ensure all plugins are loaded
  await fastify.ready();
  fastify.swagger();

  // Return the configured server instance
  return fastify;
}
