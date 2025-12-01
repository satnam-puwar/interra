import { Type } from '@sinclair/typebox';
import { SERVICE_NAME } from '@src/service-name';
import type { FastifyInstance } from 'fastify';

// Define the liveness check response schema
const livenessSchema = Type.Object({
  status: Type.Literal('alive'),
  service: Type.Literal(SERVICE_NAME),
  uptime_seconds: Type.Number(),
  timestamp: Type.String({ format: 'date-time' }),
});

export const livenessRoute = (fastify: FastifyInstance): void => {
  // Liveness probe - basic service availability
  fastify.get<{
    Reply: {
      status: 'alive';
      service: string;
      uptime_seconds: number;
      timestamp: string;
    };
  }>(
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
        status: 'alive',
        service: SERVICE_NAME,
        uptime_seconds: Math.floor(process.uptime()),
        timestamp: new Date().toISOString(),
      };
    },
  );
};
