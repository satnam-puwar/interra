/* v8 ignore start */
import type { FastifyInstance } from 'fastify';
import Fastify from 'fastify';
import type { TypeBoxTypeProvider } from '@fastify/type-provider-typebox';
import userRoutes from './routes/users';
import { createCoreAPIContainer } from '../../di';
import { errorHandlerPlugin } from '@intterra/http';
import healthRoutes from './routes/health';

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

  if (process.env['NODE-ENV'] !== 'production') {
    await fastify.register(import('@fastify/swagger-ui'), {
      routePrefix: '/docs',
      uiConfig: {
        docExpansion: 'none',
        deepLinking: false
      }
    });
  }

  // Create DI container
  const diContainer = await createCoreAPIContainer();

  // Decorate fastify instance with DI container
  fastify.decorate('diContainer', {
    getter: () => diContainer
  });

  // Decorate request with DI container
  fastify.decorateRequest('diContainer', {
    getter: () => diContainer
  });

  // Register global error handler plugin
  fastify.setErrorHandler(errorHandlerPlugin);

  // Register routes
  fastify.register(healthRoutes, { prefix: '/health' });
  fastify.register(userRoutes, { prefix: '/users' });

  // Ensure all plugins are loaded
  await fastify.ready();
  fastify.swagger();

  // Return the configured server instance
  return fastify;
}
