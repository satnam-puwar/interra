import type { EventLogServiceMediator } from '@src/bootstrap';
import type { Resource } from '@intterra/authz';
import { describeResource, errorResponseSchemas, extractCtxFromRequest, tenantResolutionMiddleware } from '@intterra/http';
import { Type } from '@sinclair/typebox';
import type { FastifyPluginCallback, FastifyRequest } from 'fastify';
import { SERVICE_NAME } from '@src/service-name';
import { v4 as uuidv4 } from 'uuid';
import { tenantHeaderSchema } from '@src/adapters/http/schemas/header.schema';

const piiAccessLogSchema = Type.Object({
  id: Type.String(),
  eventLogId: Type.String(),
  accessType: Type.String(),
  piiFields: Type.Array(Type.String()),
  principalId: Type.String(),
  tenantId: Type.String(),
  sessionId: Type.Union([Type.String(), Type.Null()]),
  ipAddress: Type.Union([Type.String(), Type.Null()]),
  userAgent: Type.Union([Type.String(), Type.Null()]),
  accessReason: Type.Union([Type.String(), Type.Null()]),
  riskScore: Type.Number(),
  complianceFlags: Type.Array(Type.String()),
  accessedAt: Type.String({ format: 'date-time' }),
});

const highRiskAccessesResponseSchema = Type.Object({
  success: Type.Literal(true),
  data: Type.Array(piiAccessLogSchema),
  meta: Type.Object({
    timestamp: Type.String({ format: 'date-time' }),
    correlationId: Type.String(),
    threshold: Type.Number(),
    count: Type.Number(),
  }),
});

export interface GetHighRiskAccessesRouteOptions {
  mediator: EventLogServiceMediator;
}

export const getHighRiskAccessesRoute: FastifyPluginCallback<GetHighRiskAccessesRouteOptions> = (
  fastify,
  opts,
  done,
) => {
  const { mediator } = opts;

  fastify.route<{
    Querystring: {
      threshold?: number;
      startDate?: string;
      endDate?: string;
    };
  }>({
    url: '/high-risk',
    method: 'GET',
    preHandler: [tenantResolutionMiddleware],
    schema: {
      summary: 'Get high-risk PII accesses',
      description: 'Retrieves PII access logs with risk scores above the specified threshold.',
      tags: ['PII Management'],
      security: [{ bearerAuth: [] }],
      headers: tenantHeaderSchema,
      querystring: Type.Object({
        threshold: Type.Optional(Type.Number({ minimum: 0, maximum: 100, default: 75 })),
        startDate: Type.Optional(Type.String({ format: 'date-time' })),
        endDate: Type.Optional(Type.String({ format: 'date-time' })),
      }),
      response: {
        200: highRiskAccessesResponseSchema,
        400: errorResponseSchemas[400],
        401: errorResponseSchemas[401],
        403: errorResponseSchemas[403],
      },
    },
    config: {
      auth: {
        requires: [
          {
            action: 'pii-access-log:read',
            resource: (req: FastifyRequest): Resource => describeResource(req, 'pii-access-log', SERVICE_NAME),
          },
        ],
      },
    },
    handler: async (request, reply) => {
      const ctx = extractCtxFromRequest(request, SERVICE_NAME);
      const { query } = request;

      const { accessLogs } = await mediator.execute('pii-access.high-risk', ctx, {
        threshold: query.threshold ?? 75,
        startDate: query.startDate ? new Date(query.startDate) : undefined,
        endDate: query.endDate ? new Date(query.endDate) : undefined,
      });

      return reply.send({
        success: true,
        data: accessLogs.map((accessLog) => ({
          id: accessLog.id,
          eventLogId: accessLog.eventLogId,
          accessType: accessLog.accessType,
          piiFields: accessLog.piiFields,
          principalId: accessLog.principalId,
          tenantId: accessLog.tenantId,
          sessionId: accessLog.sessionId,
          ipAddress: accessLog.ipAddress,
          userAgent: accessLog.userAgent,
          accessReason: accessLog.accessReason,
          riskScore: accessLog.riskScore,
          complianceFlags: accessLog.complianceFlags,
          accessedAt: accessLog.accessedAt.toISOString(),
        })),
        meta: {
          timestamp: new Date().toISOString(),
          correlationId: uuidv4(),
          threshold: query.threshold ?? 75,
          count: accessLogs.length,
        },
      });
    },
  });

  done();
};
