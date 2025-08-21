import { Type } from '@sinclair/typebox';
import type { FastifyInstance, FastifyPluginCallback } from 'fastify';

// Define the health check response schema
const healthSchema = Type.Object({
  status: Type.Literal('ok'),
  uptime: Type.Number(),
  timestamp: Type.String({ format: 'date-time' }),
});

// Define the readiness check response schema
const readinessSchema = Type.Object({
  status: Type.Literal('ready'),
  timestamp: Type.String({ format: 'date-time' }),
});

const healthRoutes: FastifyPluginCallback = (fastify: FastifyInstance) => {
  // Health endpoint - checks if service is alive
  fastify.get<{
    Reply: {
      status: 'ok';
      uptime: number;
      timestamp: string;
    };
  }>(
    '/healthy',
    {
      config: { skipAuth: true },
      schema: {
        response: {
          200: healthSchema,
        },
        tags: ['Health'],
        summary: 'Health check endpoint',
        description: 'Returns service health status',
      },
    },
    () => {
      return {
        status: 'ok',
        uptime: process.uptime(),
        timestamp: new Date().toISOString(),
      };
    },
  );

  // Readiness endpoint - checks if service is ready to accept traffic
  fastify.get<{
    Reply: {
      status: 'ready';
      timestamp: string;
    };
  }>(
    '/ready',
    {
      config: { skipAuth: true },
      schema: {
        response: {
          200: readinessSchema,
        },
        tags: ['Health'],
        summary: 'Readiness check endpoint',
        description: 'Returns service readiness status',
      },
    },
    () => {
      return {
        status: 'ready',
        timestamp: new Date().toISOString(),
      };
    },
  );

  fastify.get<{
    Reply: {
      status: 'alive';
      timestamp: string;
    };
  }>(
    '/ping',
    {
      config: { skipAuth: true },
      schema: {
        response: {
          200: Type.Object({
            status: Type.Literal('alive'),
            timestamp: Type.String({ format: 'date-time' }),
          }),
        },
        tags: ['Health'],
        summary: 'Ping endpoint',
        description: 'Simple alive check',
      },
    },
    () => {
      return {
        status: 'alive',
        timestamp: new Date().toISOString(),
      };
    },
  );
};

export default healthRoutes;
