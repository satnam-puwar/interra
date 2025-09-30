import Fastify, { type FastifyInstance } from 'fastify';
import { TypeBoxTypeProvider } from '@fastify/type-provider-typebox';
import type { EventLogServiceDIContainer } from '../../di';
import { healthRoutes } from './routes/health.route';
import { eventRoutes } from './routes/events.route';
import { eventTypeRoutes } from './routes/event-types.route';

export async function buildServer(
  container?: EventLogServiceDIContainer
): Promise<FastifyInstance> {
  const fastify = Fastify({
    logger: {
      level: process.env.LOG_LEVEL || 'info',
    },
  }).withTypeProvider<TypeBoxTypeProvider>();

  // Register health routes (no DI required)
  await fastify.register(healthRoutes);

  if (container) {
    // Register main API routes with DI container
    await fastify.register(eventRoutes, {
      eventService: container.eventService,
      authClient: container.authorizationClient,
    });

    await fastify.register(eventTypeRoutes, {
      eventTypeService: container.eventTypeService,
      authClient: container.authorizationClient,
    });
  }

  // Global error handler
  fastify.setErrorHandler(async (error, request, reply) => {
    fastify.log.error(error);

    let statusCode = 500;
    let errorCode = 'INTERNAL_ERROR';
    let message = 'Internal Server Error';

    if (error.statusCode) {
      statusCode = error.statusCode;
    }

    if (error.message) {
      message = error.message;
    }

    // Map specific error types
    if (error.name === 'ValidationError') {
      statusCode = 400;
      errorCode = 'VALIDATION_ERROR';
    }

    reply.code(statusCode).send({
      success: false,
      error: {
        code: errorCode,
        message,
        details: error.validation || {},
      },
      meta: {
        timestamp: new Date().toISOString(),
        correlation_id: request.headers['x-correlation-id'] || 'unknown',
      },
    });
  });

  return fastify;
}