import { Type } from '@sinclair/typebox';
import { SERVICE_NAME } from '@src/service-name';
import type { FastifyInstance } from 'fastify';

// Define the liveness check response schema
const livenessSchema = Type.Object({
  status: Type.Literal('alive'),
  service: Type.Literal(SERVICE_NAME),
  uptimeSeconds: Type.Number(),
  version: Type.String(),
  timestamp: Type.String({ format: 'date-time' }),
});

export const livenessRoute = (fastify: FastifyInstance): void => {
  // Liveness probe - basic service availability
  fastify.get<{
    Reply: {
      status: 'alive';
      service: string;
      uptimeSeconds: number;
      version: string;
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
        uptimeSeconds: Math.floor(process.uptime()),
        timestamp: new Date().toISOString(),
        version: '1.0.0',
      };
    },
  );
};
