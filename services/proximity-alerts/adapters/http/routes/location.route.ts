import { FastifyPluginAsync } from 'fastify';
import { Type } from '@sinclair/typebox';
import { validateLocationEvent } from '../../../domain/events/validators.js';

const LocationEventSchema = Type.Object({
  userId: Type.String({ minLength: 1 }),
  lat: Type.Number({ minimum: -90, maximum: 90 }),
  lon: Type.Number({ minimum: -180, maximum: 180 }),
  proximityKm: Type.Optional(Type.Number({ minimum: 0 })),
  timestamp: Type.Optional(Type.Number()),
  metadata: Type.Optional(Type.Record(Type.String(), Type.Unknown())),
});

const LocationResponseSchema = Type.Object({
  success: Type.Boolean(),
  message: Type.String(),
});

const ErrorResponseSchema = Type.Object({
  success: Type.Literal(false),
  errors: Type.Array(Type.String()),
});

const locationRoutes: FastifyPluginAsync = async (fastify) => {
  // POST /locations
  fastify.post('/', {
    schema: {
      description: 'Submit location update',
      tags: ['Locations'],
      body: LocationEventSchema,
      response: {
        202: LocationResponseSchema,
        400: ErrorResponseSchema,
        500: ErrorResponseSchema,
      },
    },
    handler: async (request, reply) => {
      const diContainer = (request as any).diContainer;
      const { eventHubService } = diContainer;

      try {
        const body = request.body;
        const validation = validateLocationEvent(body);

        if (!validation.isValid) {
          return reply.status(400).send({
            success: false,
            errors: validation.errors,
          });
        }

        await eventHubService.publishLocation(validation.data!);

        return reply.status(202).send({
          success: true,
          message: 'Location update queued for processing',
        });
      } catch (error) {
        fastify.log.error({ err: error }, 'Error processing location event');
        
        return reply.status(500).send({
          success: false,
          errors: ['Internal server error'],
        });
      }
    },
  });
};

export default locationRoutes;
