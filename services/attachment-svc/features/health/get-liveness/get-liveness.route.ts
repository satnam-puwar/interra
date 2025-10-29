import { Type } from '@sinclair/typebox';
import type { FastifyInstance } from 'fastify';

// Define the liveness check response schema
const livenessSchema = Type.Object({
  status: Type.Literal('alive'),
  uptime_seconds: Type.Number(),
  timestamp: Type.String({ format: 'date-time' }),
});

export function buildLivenessRoute(fastify: FastifyInstance): void {
  // Liveness probe - basic service availability
  fastify.get<{
    Reply: {
      status: 'alive';
      uptime_seconds: number;
      timestamp: string;
    };
  }>(
    '/health/live',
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
        uptime_seconds: Math.floor(process.uptime()),
        timestamp: new Date().toISOString(),
      };
    },
  );
}
