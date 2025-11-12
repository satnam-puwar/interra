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
import { SERVICE_NAME } from '@src/service-name';
import type { FastifyPluginCallback, FastifyRequest } from 'fastify';
import {
  createStationRequestSchema,
  stationResponseSchema,
  mapStationResponseToDTO,
} from '../../schemas/shared.schema';

export interface CreateStationRouteOptions {
  mediator: CadServiceMediator;
}

export const createStationRoute: FastifyPluginCallback<CreateStationRouteOptions> = (fastify, opts, done) => {
  fastify.route<{
    Body: typeof createStationRequestSchema.static;
  }>({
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
      const ctx = extractCtxFromRequest(req, SERVICE_NAME);
      const body = { ...req.body };
      const { mediator } = opts;

      // - If latitude/longitude are not provided, address fields must be present.
      const hasLatitude = body.latitude !== undefined && body.latitude !== null;
      const hasLongitude = body.longitude !== undefined && body.longitude !== null;

      if ((hasLatitude && !hasLongitude) || (!hasLatitude && hasLongitude)) {
        throw new BadValueError('Both latitude and longitude must be provided together');
      }

      const hasCoords = hasLatitude && hasLongitude;

      // When coordinates are not provided, require a full address: address1, city, state, postalCode, country
      const requiredAddressFields: Array<keyof typeof createStationRequestSchema.static> = [
        'address1',
        'city',
        'state',
        'postalCode',
        'country',
      ];
      const hasAddress = requiredAddressFields.every(f => {
        const v = body[f];
        return typeof v === 'string' && v.trim() !== '';
      });

      if (!hasCoords && !hasAddress) {
        throw new BadValueError(
          'Either latitude/longitude or a complete address (address1, city, state, postalCode, country) must be provided',
        );
      }

      if (hasCoords) {
        const lat = Number(body.latitude);
        const lon = Number(body.longitude);
        if (Number.isNaN(lat) || lat < -90 || lat > 90) {
          throw new BadValueError('latitude must be a valid number between -90 and 90');
        }
        if (Number.isNaN(lon) || lon < -180 || lon > 180) {
          throw new BadValueError('longitude must be a valid number between -180 and 180');
        }
      }

      const formattedStartDate =
        typeof body.startDate === 'string' && body.startDate.trim() !== '' ? new Date(body.startDate) : null;

      const formattedEndDate =
        typeof body.endDate === 'string' && body.endDate.trim() !== '' ? new Date(body.endDate) : null;

      // Start date must be before end date if both provided
      if (formattedStartDate != null && formattedEndDate != null) {
        if (formattedStartDate > formattedEndDate) {
          throw new BadValueError('Start date must be before endDate');
        }
      }

      const result = await mediator.execute('station.create', ctx, {
        title: body.name,
        description: body.description ?? null,
        identifier: body.identifier ?? null,
        agencyId: new UUID(body.agencyId),
        version: 1,
        jurisdictionLevel1Id:
          typeof body.jurisdictionLevel1Id === 'string' && body.jurisdictionLevel1Id.trim() !== ''
            ? new UUID(body.jurisdictionLevel1Id)
            : null,
        jurisdictionLevel2Id:
          typeof body.jurisdictionLevel2Id === 'string' && body.jurisdictionLevel2Id.trim() !== ''
            ? new UUID(body.jurisdictionLevel2Id)
            : null,
        jurisdictionLevel3Id:
          typeof body.jurisdictionLevel3Id === 'string' && body.jurisdictionLevel3Id.trim() !== ''
            ? new UUID(body.jurisdictionLevel3Id)
            : null,
        jurisdictionLevel4Id:
          typeof body.jurisdictionLevel4Id === 'string' && body.jurisdictionLevel4Id.trim() !== ''
            ? new UUID(body.jurisdictionLevel4Id)
            : null,
        status: body.status ?? null,
        startDate: formattedStartDate,
        endDate: formattedEndDate,
        address1: body.address1 ?? null,
        address2: body.address2 ?? null,
        city: body.city ?? null,
        state: body.state ?? null,
        postalCode: body.postalCode ?? null,
        country: body.country ?? null,
        latitude: hasLatitude ? Number(body.latitude) : null,
        longitude: hasLongitude ? Number(body.longitude) : null,
      });

      // Return 201 with created station (assume mediator returns an object with id and fields)
      return reply.code(201).send(mapStationResponseToDTO(result));
    },
  });

  done();
};
