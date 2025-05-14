import { Type } from '@sinclair/typebox';
import type { FastifyInstance, FastifyPluginCallback } from 'fastify';

// Define the health check response schema
const healthSchema = Type.Object({
  status: Type.Literal('ok'),
  uptime: Type.Number(),
  timestamp: Type.String({ format: 'date-time' }),
});

const healthRoutes: FastifyPluginCallback = (fastify: FastifyInstance) => {
  fastify.get<{
    Reply: {
      status: 'ok';
      uptime: number;
      timestamp: string;
    }
  }>(
    '/',
    {
      schema: {
        response: {
          200: healthSchema,
        },
        tags: ['Health'],
        summary: 'Health check endpoint',
      },
    },
    () => {
      return {
        status: 'ok',
        uptime: process.uptime(),
        timestamp: new Date().toISOString(),
      };
    }
  );
};

export default healthRoutes;
