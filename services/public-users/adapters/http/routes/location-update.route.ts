import { errorResponseSchemas } from '@intterra/http';
import { Type, type Static } from '@sinclair/typebox';
import type { FastifyInstance, FastifyPluginCallback, FastifyRequest } from 'fastify';

/**
 * HTTP Request Schema for location updates
 * Matches the LocationEvent interface but timestamp is optional
 * (server generates if client doesn't provide)
 */
const locationUpdateRequestSchema = Type.Object(
  {
    userId: Type.String({ format: 'uuid', description: 'User ID (must match authenticated user)' }),
    lat: Type.Number({
      minimum: -90,
      maximum: 90,
      description: 'Latitude in decimal degrees',
    }),
    lon: Type.Number({
      minimum: -180,
      maximum: 180,
      description: 'Longitude in decimal degrees',
    }),
    timestamp: Type.Optional(
      Type.Number({
        description:
          'Unix timestamp in milliseconds when location was captured. Optional - server generates if not provided. Must not be more than 5 minutes in future or 24 hours in past.',
        examples: [1729512345678],
      }),
    ),
    metadata: Type.Optional(
      Type.Record(Type.String(), Type.Unknown(), {
        description:
          'Optional metadata about the location reading (e.g., GPS accuracy, device type, source)',
        examples: [{ accuracy: 10.5, source: 'gps', deviceType: 'iOS' }],
      }),
    ),
  },
  {
    $id: 'LocationUpdateRequest',
    description: 'Request body for submitting a real-time location update',
  },
);

/**
 * HTTP Response Schema for successful location update
 */
const locationUpdateResponseSchema = Type.Object(
  {
    success: Type.Boolean({ description: 'Whether the location update was queued successfully' }),
    message: Type.String({ description: 'Human-readable status message' }),
  },
  {
    $id: 'LocationUpdateResponse',
    description: 'Response after successfully queuing a location update',
  },
);

/**
 * TypeScript types inferred from schemas
 */
type LocationUpdateRequest = Static<typeof locationUpdateRequestSchema>;
type LocationUpdateResponse = Static<typeof locationUpdateResponseSchema>;

/**
 * HTTP routes for location updates
 * POST /user/location-update - Submit real-time location update
 */
const locationUpdateRoute: FastifyPluginCallback = (fastify: FastifyInstance, _opts, done) => {
  const { locationUpdateService } = fastify.diContainer;

  fastify.post<{
    Body: LocationUpdateRequest;
    Reply: LocationUpdateResponse;
  }>(
    '/location-update',
    {
      schema: {
        summary: 'Submit real-time location update',
        description:
          'Submit a real-time location update for proximity alert processing. Users can only submit their own location. Timestamp is optional - if not provided, server generates it. If provided, it must not be more than 5 minutes in the future or 24 hours in the past. This is distinct from /user/locations which manages saved/favorite locations.',
        tags: ['Location Tracking'],
        security: [{ bearerAuth: [] }],
        body: locationUpdateRequestSchema,
        response: {
          202: locationUpdateResponseSchema,
          400: errorResponseSchemas[400],
          401: errorResponseSchemas[401],
          403: errorResponseSchemas[403],
          500: errorResponseSchemas[500],
        },
      },
    },
    async (request: FastifyRequest<{ Body: LocationUpdateRequest }>, reply) => {
      const { principal } = request;

      // Delegate to service layer for business logic and validation
      await locationUpdateService.processLocationUpdate(request.body, principal);

      // Return 202 Accepted (async processing)
      return reply.status(202).send({
        success: true,
        message: 'Location update queued for processing',
      });
    },
  );

  done();
};

export default locationUpdateRoute;
