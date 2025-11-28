import type { NotificationServiceMediator } from '../../bootstrap';
import type { FastifyPluginCallback } from 'fastify';

export type HealthRoutesOptions = {
  mediator: NotificationServiceMediator;
};

export const healthRoutes: FastifyPluginCallback<HealthRoutesOptions> = (fastify, opts, done) => {
  const { mediator } = opts;

  fastify.get('/ready', async (request, reply) => {
    const result = await (mediator as any).send(
      {
        logger: request.log,
        requestId: request.id,
      },
      'health.getReady',
      undefined,
    );

    if (!result.ready) {
      reply.status(503);
    }

    return result;
  });

  done();
};
