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
import { UUID } from '@intterra/shared-domain/value-objects';
import { tenantHeaderSchema } from '@intterra/http';

const piiEventAuditLog = Type.Object({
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

const responseSchema = Type.Array(piiEventAuditLog);

export interface GetEventAuditTrailRouteOptions {
  mediator: EventLogServiceMediator;
}

export const getEventAuditTrail: FastifyPluginCallbackTypebox<GetEventAuditTrailRouteOptions> = (
  fastify,
  opts,
  done,
) => {
  const { mediator } = opts;

  fastify.route<{
    Params: { eventLogId: string };
    Querystring: { includeSystemAccess?: boolean; sortOrder?: 'asc' | 'desc' };
  }>({
    url: '/:eventLogId/pii-audit-trail',
    method: 'GET',
    preHandler: [tenantResolutionMiddleware],
    schema: {
      summary: 'Get PII Audit Trail for Event Log',
      description: 'Retrieves the PII audit trail for a specific event log.',
      tags: ['PII Access Logs'],
      security: [{ bearerAuth: [] }],
      headers: tenantHeaderSchema,
      querystring: Type.Object({
        includeSystemAccess: Type.Optional(Type.Boolean()),
        sortOrder: Type.Optional(Type.Union([Type.Literal('asc'), Type.Literal('desc')])),
      }),
      response: {
        200: responseSchema,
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
      const { params, query } = request;

      const response = await mediator.execute('pii-access.event-audit-trail', ctx, {
        eventLogId: new UUID(params.eventLogId),
        options: {
          includeSystemAccess: query.includeSystemAccess,
          sortOrder: query.sortOrder,
        },
      });

      reply.send(
        response.map(log => ({
          id: log.id.attributes.value,
          eventLogId: log.eventLogId.attributes.value,
          accessType: log.accessType,
          piiFields: log.piiFields,
          tenantId: log.tenantId.attributes.value,
          sessionId: log.sessionId ?? null,
          ipAddress: log.ipAddress ?? null,
          userAgent: log.userAgent ?? null,
          accessReason: log.accessReason ?? null,
          riskScore: log.riskScore,
          complianceFlags: log.complianceFlags,
          accessedAt: log.accessedAt,
        })),
      );
    },
  });

  done();
};
