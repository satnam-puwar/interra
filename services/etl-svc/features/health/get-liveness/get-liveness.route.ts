import type { FastifyPluginCallbackTypebox } from '@fastify/type-provider-typebox';
import { Type } from '@sinclair/typebox';
import { SERVICE_NAME } from '@src/service-name';

// Define the liveness check response schema
const livenessSchema = Type.Object({
  status: Type.Literal('alive'),
  service: Type.String(),
  uptime_seconds: Type.Number(),
  timestamp: Type.String({ format: 'date-time' }),
});

export const livenessRoute: FastifyPluginCallbackTypebox = (fastify, _opts, done) => {
  // Liveness probe - basic service availability
  fastify.get(
    '/live',
    {
      schema: {
        summary: 'Liveness probe endpoint',
        description: 'Basic service availability check',
        tags: ['Health'],
        security: [],
        response: {
          200: livenessSchema,
        },
      },
      config: {
        auth: {
          allowAnonymous: true,
        },
      },
    },
    () => {
      return {
        status: 'alive' as const,
        service: SERVICE_NAME,
        uptime_seconds: Math.floor(process.uptime()),
        timestamp: new Date().toISOString(),
      };
    },
  );

  done();
};
