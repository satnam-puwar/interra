import { UserLocationUpdate } from '@domain/entities/user-location-update';
import { errorResponseSchemas } from '@intterra/http';
import { ForbiddenError } from '@intterra/errors';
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
 * HTTP Response Schema for failed location update (502 Bad Gateway)
 * Uses same format as success response for consistency
 */
const locationUpdateErrorResponseSchema = Type.Object(
  {
    success: Type.Literal(false, {
      description: 'Indicates the location update failed to be queued',
    }),
    message: Type.String({ description: 'Human-readable error message' }),
  },
  {
    $id: 'LocationUpdateErrorResponse',
    description: 'Response when unable to queue location update due to downstream service failure',
  },
);

/**
 * TypeScript types inferred from schemas
 */
type LocationUpdateRequest = {
  userId: string;
  lat: number;
  lon: number;
  timestamp?: number;
  metadata?: Record<string, unknown>;
};

type LocationUpdateResponse = {
  success: boolean;
  message: string;
};

/**
 * HTTP routes for location updates
 * POST /user/location-update - Submit real-time location update
 */
const locationUpdateRoute: FastifyPluginCallback = (fastify: FastifyInstance, _opts, done) => {
  const { locationEventPublisher } = fastify.diContainer;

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
          502: locationUpdateErrorResponseSchema, // Custom schema matching {success, message} format
        },
      },
    },
    async (
      request: FastifyRequest<{ Body: Static<typeof locationUpdateRequestSchema> }>,
      reply,
    ) => {
      const { userId, lat, lon, timestamp, metadata } = request.body;
      const { principal } = request;

      // Authorization: User can ONLY submit their own location
      if (principal.userId.attributes.value !== userId) {
        throw new ForbiddenError('Users can only submit their own location');
      }

      // Validate location data using domain entity
      const locationUpdate = UserLocationUpdate.create({
        userId: principal.userId,
        lat,
        lon,
        ...(timestamp !== undefined && { timestamp }),
        ...(metadata !== undefined && { metadata }),
      });

      // Determine timestamp and source
      const finalTimestamp = locationUpdate.getTimestamp();
      const timestampSource = locationUpdate.getTimestampSource();

      // Log incoming request with reduced coordinate precision to minimize PII
      request.log.info(
        {
          userId,
          lat: Number(lat.toFixed(4)), // Reduce precision (~11m accuracy)
          lon: Number(lon.toFixed(4)),
          timestamp: finalTimestamp,
          timestampSource,
          hasMetadata: metadata !== undefined,
        },
        'Location update received',
      );

      try {
        // Publish to Event Hub
        // IMPORTANT: This await blocks the HTTP request until Event Hub acknowledges receipt
        // Current configuration: up to ~16.5s max (3 attempts × 5s timeout + 1.5s backoff)
        //
        // This violates the ideal semantics of 202 Accepted (fire-and-forget), but provides
        // important benefits:
        // 1. Immediate feedback to client if Event Hub is down (502 vs silent failure)
        // 2. Simpler architecture - no additional message queue infrastructure
        // 3. Request-level retries with exponential backoff
        //
        // Trade-offs:
        // - Client must wait for Event Hub acknowledgment (adds latency)
        // - HTTP thread blocked during publish (limits concurrent requests per worker)
        // - Client timeout risk if Event Hub is slow (but 16.5s is typically acceptable)
        //
        // Future improvements if throughput becomes a concern:
        // - Remove await for fire-and-forget (loses error feedback)
        // - Add message queue (Redis Streams, SQS) for async processing
        // - Further reduce timeout/retries if 16.5s is too long
        await locationEventPublisher.publishLocationUpdate({
          userId,
          lat,
          lon,
          timestamp: finalTimestamp,
          metadata: {
            ...metadata,
            timestampSource,
          },
        });

        // Return 202 Accepted (async processing)
        return reply.status(202).send({
          success: true,
          message: 'Location update queued for processing',
        });
      } catch (error) {
        // Event Hub failed after all retries
        request.log.error(
          {
            // Omit userId and coordinates from error logs to reduce PII
            error: error instanceof Error ? error.message : 'Unknown error',
          },
          'Failed to publish location update to Event Hub',
        );

        return reply.status(502).send({
          success: false,
          message: 'Failed to publish location update',
        });
      }
    },
  );

  done();
};

export default locationUpdateRoute;
