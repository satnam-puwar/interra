import type { CadServiceMediator } from '@src/bootstrap';
import {
  describeResource,
  errorResponseSchemas,
  extractCtxFromRequest,
  tenantHeaderSchema,
  tenantResolutionMiddleware,
} from '@intterra/http';
import type { Resource } from '@intterra/authz';
import { UUID, Coordinate, Address } from '@intterra/shared-domain/value-objects';
import { BadValueError } from '@intterra/errors';
import { SERVICE_NAME } from '@src/service-name';
import type { FastifyPluginCallback, FastifyRequest } from 'fastify';
import {
  createStationRequestSchema,
  stationResponseSchema,
  mapStationResponseToDTO,
} from '../../schemas/shared.schema';
import type { StationStatus } from '@src/domain/entities/station.entity';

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

      let coordinateVO: Coordinate | undefined;
      if (body.coordinate !== undefined && body.coordinate !== null) {
        const c = body.coordinate;
        try {
          coordinateVO = new Coordinate(c);
        } catch (err) {
          throw new BadValueError((err as Error).message);
        }
      }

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

      if (coordinateVO === undefined && !hasAddress) {
        throw new BadValueError(
          'Either coordinate or a complete address (address1, city, state, postalCode, country) must be provided',
        );
      }

      const formattedStartDate = body.startDate !== undefined ? new Date(body.startDate) : null;

      const formattedEndDate = body.endDate !== undefined ? new Date(body.endDate) : null;

      // Start date must be before end date if both provided
      if (formattedStartDate != null && formattedEndDate != null) {
        if (formattedStartDate > formattedEndDate) {
          throw new BadValueError('Start date must be before end date');
        }
      }

      // Build address value object if any address fields provided
      let addressVO;
      const hasAnyAddressField = requiredAddressFields.some(f => {
        const v = body[f];
        return typeof v === 'string' && v.trim() !== '';
      });
      if (hasAnyAddressField) {
        addressVO = {
          ...(body.address1 !== undefined && { address1: body.address1 }),
          ...(body.address2 !== undefined && { address2: body.address2 }),
          ...(body.city !== undefined && { city: body.city }),
          ...(body.state !== undefined && { state: new UUID(body.state) }),
          ...(body.postalCode !== undefined && { postalCode: body.postalCode }),
          ...(body.country !== undefined && { country: new UUID(body.country) }),
        };
      }

      const requestPayload = {
        title: body.name,
        identifier: body.identifier ?? null,
        agencyId: new UUID(body.agencyId),
        version: 1,
        ...(body.jurisdictions !== undefined && { jurisdictions: body.jurisdictions.map(j => new UUID(j)) }),
        ...(body.description !== undefined && { description: body.description }),
        ...(body.status !== undefined && { status: body.status as StationStatus }),
        ...(formattedStartDate !== null && { startDate: formattedStartDate }),
        ...(formattedEndDate !== null && { endDate: formattedEndDate }),
        ...(addressVO !== undefined && { address: new Address(addressVO) }),
        ...(coordinateVO !== undefined && {
          latitude: coordinateVO.lat,
          longitude: coordinateVO.lon,
        }),
      };

      const result = await mediator.execute('station.create', ctx, requestPayload);

      // Return 201 with created station (assume mediator returns an object with id and fields)
      return reply.code(201).send(mapStationResponseToDTO(result.station, result.jurisdictionDetails));
    },
  });

  done();
};
