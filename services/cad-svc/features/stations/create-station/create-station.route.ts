import type { CadServiceMediator } from '@src/bootstrap';
import {
  describeResource,
  errorResponseSchemas,
  extractCtxFromRequest,
  tenantHeaderSchema,
  tenantResolutionMiddleware,
} from '@intterra/http';
import type { Resource } from '@intterra/authz';
import { UUID } from '@intterra/shared-domain/value-objects';
import { BadValueError } from '@intterra/errors';
import { Type } from '@sinclair/typebox';
import { SERVICE_NAME } from '@src/service-name';
import type { FastifyPluginCallback, FastifyRequest } from 'fastify';

// Request schema for creating a station
export const createStationRequestSchema = Type.Object({
  title: Type.String({ minLength: 1, maxLength: 255 }),
  description: Type.Optional(Type.String({ maxLength: 1000 })),
  identifier: Type.Optional(Type.String({ maxLength: 100 })),
  agencyId: Type.String({ format: 'uuid' }),
  address1: Type.Optional(Type.String()),
  address2: Type.Optional(Type.String()),
  city: Type.Optional(Type.String()),
  state: Type.Optional(Type.String()),
  postalCode: Type.Optional(Type.String()),
  country: Type.Optional(Type.String()),
  staffingLevel: Type.Optional(Type.Number()),
  // geom omitted for now; it can be supplied later via update
});

// Minimal response schema (for OpenAPI only)
export const stationResponseSchema = Type.Object({
  id: Type.String({ format: 'uuid' }),
  title: Type.String(),
  description: Type.Optional(Type.String()),
  agencyId: Type.String({ format: 'uuid' }),
});

export interface CreateStationRouteOptions {
  mediator: CadServiceMediator;
}

export const createStationRoute: FastifyPluginCallback<CreateStationRouteOptions> = (fastify, opts, done) => {
  const { mediator } = opts;

  fastify.route({
    method: 'POST',
    url: '/',
    preHandler: [tenantResolutionMiddleware],
    schema: {
      tags: ['Stations'],
      summary: 'Create a station',
      description: 'Create a new station for the tenant',
      security: [{ bearerAuth: [] }],
      headers: tenantHeaderSchema,
      body: createStationRequestSchema,
      response: {
        201: stationResponseSchema,
        400: errorResponseSchemas[400],
        401: errorResponseSchemas[401],
        403: errorResponseSchemas[403],
        500: errorResponseSchemas[500],
      },
    },
    config: {
      auth: {
        requires: [
          {
            action: 'station:create',
            resource: (req: FastifyRequest): Resource => describeResource(req, 'station', SERVICE_NAME),
          },
        ],
      },
    },
    handler: async (req, reply) => {
      const ctx = extractCtxFromRequest(req);

      const body = req.body as unknown as Record<string, unknown>;

      // Validate agencyId is a UUID
      try {
        new UUID(body.agencyId as string);
      } catch (error) {
        req.log.warn({ error, agencyId: body.agencyId }, 'Invalid agencyId');
        throw new BadValueError('agencyId must be a valid uuid');
      }

      const mediatorAny = mediator as unknown as { execute: (...args: unknown[]) => Promise<unknown> };

      console.log('Created station:', body);
      let result;
      try {
        result = await mediatorAny.execute('station.create', ctx, {
          title: body.title,
          description: body.description ?? undefined,
          identifier: body.identifier ?? undefined,
          agencyId: new UUID(body.agencyId as string),
          address1: body.address1 ?? undefined,
          address2: body.address2 ?? undefined,
          city: body.city ?? undefined,
          state: body.state ?? undefined,
          postalCode: body.postalCode ?? undefined,
          country: body.country ?? undefined,
          staffingLevel: body.staffingLevel ?? undefined,
        });
      } catch (error) {
        // Let the shared error handler map the error to an HTTP response
        req.log.error({ err: error }, 'Error creating station route');
        throw error;
      }

      console.log('Created station result:', result);

      // Return 201 with created station (assume mediator returns an object with id and fields)
      return reply.code(201).send(result);
    },
  });

  done();
};
