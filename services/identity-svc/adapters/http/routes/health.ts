import { allowAnonymous } from '@intterra/http';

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

// Shared config for public (anonymous) routes
export const PUBLIC_ROUTE_CONFIG = { config: { auth: allowAnonymous } } as const;

const healthRoutes: FastifyPluginCallback = (fastify: FastifyInstance, _opts, done: () => void) => {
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
      ...PUBLIC_ROUTE_CONFIG,
      schema: {
        summary: 'Health check endpoint',
        description: 'Returns service health status',
        tags: ['Health'],
        security: [],
        response: {
          200: healthSchema,
        },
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
      ...PUBLIC_ROUTE_CONFIG,
      schema: {
        summary: 'Readiness check endpoint',
        description: 'Returns service readiness status',
        tags: ['Health'],
        security: [],
        response: {
          200: readinessSchema,
        },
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
      ...PUBLIC_ROUTE_CONFIG,
      schema: {
        summary: 'Ping endpoint',
        description: 'Simple alive check',
        tags: ['Health'],
        security: [],
        response: {
          200: Type.Object({
            status: Type.Literal('alive'),
            timestamp: Type.String({ format: 'date-time' }),
          }),
        },
      },
    },
    () => {
      return {
        status: 'alive',
        timestamp: new Date().toISOString(),
      };
    },
  );

  done();
};

export default healthRoutes;
