import { FastifyPluginAsync } from 'fastify';
import { Type } from '@sinclair/typebox';
import { validateIncidentEvent } from '../../../domain/events/validators.js';

const IncidentEventSchema = Type.Object({
  incidentId: Type.Optional(Type.String()),
  tenantId: Type.String({ minLength: 1 }),
  name: Type.String({ minLength: 1 }),
  description: Type.Optional(Type.String()),
  lat: Type.Number({ minimum: -90, maximum: 90 }),
  lon: Type.Number({ minimum: -180, maximum: 180 }),
  radiusMeters: Type.Number({ minimum: 1 }),
  status: Type.Optional(Type.Union([
    Type.Literal('active'),
    Type.Literal('inactive'),
    Type.Literal('resolved'),
  ])),
  incidentCreationTimestamp: Type.Optional(Type.String({ format: 'date-time' })),
  endedAt: Type.Optional(Type.String({ format: 'date-time' })),
  metadata: Type.Optional(Type.Record(Type.String(), Type.Unknown())),
  eventType: Type.Optional(Type.Union([
    Type.Literal('create'),
    Type.Literal('update'),
    Type.Literal('reindex'),
  ])),
});

const IncidentResponseSchema = Type.Object({
  success: Type.Boolean(),
  message: Type.String(),
});

const ErrorResponseSchema = Type.Object({
  success: Type.Literal(false),
  errors: Type.Array(Type.String()),
});

const incidentRoutes: FastifyPluginAsync = async (fastify) => {
  // POST /incidents
  fastify.post('/', {
    schema: {
      description: 'Submit incident event',
      tags: ['Incidents'],
      body: IncidentEventSchema,
      response: {
        202: IncidentResponseSchema,
        400: ErrorResponseSchema,
        500: ErrorResponseSchema,
      },
    },
    handler: async (request, reply) => {
      const diContainer = (request as any).diContainer;
      const { eventHubService } = diContainer;

      try {
        const body = request.body;
        const validation = validateIncidentEvent(body);

        if (!validation.isValid) {
          return reply.status(400).send({
            success: false,
            errors: validation.errors,
          });
        }

        await eventHubService.publishIncident(validation.data!);

        return reply.status(202).send({
          success: true,
          message: 'Incident queued for processing',
        });
      } catch (error) {
        fastify.log.error({ err: error }, 'Error processing incident event');
        
        return reply.status(500).send({
          success: false,
          errors: ['Internal server error'],
        });
      }
    },
  });
};

export default incidentRoutes;
