import { Type } from '@sinclair/typebox';
import type { FastifyInstance } from 'fastify';

// Define the health check response schema
const healthSchema = Type.Object({
  status: Type.Literal('healthy'),
  service: Type.Literal('attachment-svc'),
  version: Type.String(),
  timestamp: Type.String({ format: 'date-time' }),
});

export function buildHealthRoute(fastify: FastifyInstance): void {
  // Basic health endpoint
  fastify.get<{
    Reply: {
      status: 'healthy';
      service: 'attachment-svc';
      version: string;
      timestamp: string;
    };
  }>(
    '/health',
    {
      schema: {
        summary: 'Basic health check endpoint',
        description: 'Returns service health status',
        tags: ['Health'],
        security: [],
        response: {
          200: healthSchema,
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
        status: 'healthy',
        service: 'attachment-svc',
        version: '1.0.0',
        timestamp: new Date().toISOString(),
      };
    },
  );
}
