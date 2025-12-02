import type { EventLogServiceMediator } from '@src/bootstrap';
import type { Resource } from '@intterra/authz';
import {
  describeResource,
  errorResponseSchemas,
  extractCtxFromRequest,
  tenantResolutionMiddleware,
} from '@intterra/http';
import { Type } from '@sinclair/typebox';
import type { FastifyPluginCallbackTypebox } from '@fastify/type-provider-typebox';
import type { FastifyRequest } from 'fastify';
import { SERVICE_NAME } from '@src/service-name';
import { v4 as uuidv4 } from 'uuid';
import { tenantHeaderSchema } from '@intterra/http';

const aggregationQuerySchema = Type.Object({
  aggregationType: Type.Union([
    Type.Literal('daily_counts'),
    Type.Literal('hourly_counts'),
    Type.Literal('service_summary'),
    Type.Literal('event_type_summary'),
  ]),
  service: Type.Optional(Type.String()),
  eventType: Type.Optional(Type.String()),
  fromDate: Type.String({ format: 'date-time' }),
  toDate: Type.String({ format: 'date-time' }),
  groupBy: Type.Optional(Type.Union([Type.Literal('service'), Type.Literal('eventType'), Type.Literal('userId')])),
});

const aggregationResponseSchema = Type.Object({
  success: Type.Literal(true),
  data: Type.Object({
    aggregationType: Type.String(),
    period: Type.Object({
      from: Type.String({ format: 'date-time' }),
      to: Type.String({ format: 'date-time' }),
    }),
    results: Type.Array(
      Type.Object(
        {
          date: Type.Optional(Type.String()),
          totalEvents: Type.Integer(),
          breakdown: Type.Optional(Type.Record(Type.String(), Type.Integer())),
        },
        { additionalProperties: false },
      ),
    ),
    summary: Type.Object({
      totalEvents: Type.Integer(),
      averagePerDay: Type.Optional(Type.Number()),
      peakDay: Type.Optional(Type.String()),
      peakEvents: Type.Optional(Type.Integer()),
    }),
  }),
  meta: Type.Object({
    timestamp: Type.String({ format: 'date-time' }),
    correlationId: Type.String(),
  }),
});

export interface GetAggregateRouteOptions {
  mediator: EventLogServiceMediator;
}

export const getAggregateRoute: FastifyPluginCallbackTypebox<GetAggregateRouteOptions> = (fastify, opts, done) => {
  const { mediator } = opts;

  fastify.route<{
    Querystring: typeof aggregationQuerySchema.static;
  }>({
    url: '/aggregate',
    method: 'GET',
    preHandler: [tenantResolutionMiddleware],
    schema: {
      summary: 'Get event aggregations',
      description: 'Retrieves aggregated event data based on the provided criteria.',
      tags: ['Events'],
      security: [{ bearerAuth: [] }],
      headers: tenantHeaderSchema,
      querystring: aggregationQuerySchema,
      response: {
        200: aggregationResponseSchema,
        400: errorResponseSchemas[400],
        401: errorResponseSchemas[401],
        403: errorResponseSchemas[403],
      },
    },
    config: {
      auth: {
        requires: [
          {
            action: 'event:read',
            resource: (req: FastifyRequest): Resource => describeResource(req, 'event-aggregate', SERVICE_NAME),
          },
        ],
      },
    },
    handler: async (request, reply) => {
      const ctx = extractCtxFromRequest(request, SERVICE_NAME);
      const { query } = request;

      const criteria = {
        tenantId: ctx.resolvedTenantId,
        aggregationType: query.aggregationType,
        fromDate: new Date(query.fromDate),
        toDate: new Date(query.toDate),
        ...(query.service != null && { service: query.service }),
        ...(query.eventType != null && { eventType: query.eventType }),
        ...(query.groupBy != null && { groupBy: query.groupBy }),
      };

      // Execute use case through mediator
      const { result } = await mediator.execute('event.get-aggregate', ctx, { criteria });

      return reply.send({
        success: true,
        data: {
          ...result,
          period: {
            from: result.period.from.toISOString(),
            to: result.period.to.toISOString(),
          },
        },
        meta: {
          timestamp: new Date().toISOString(),
          correlationId: uuidv4(),
        },
      });
    },
  });

  done();
};
