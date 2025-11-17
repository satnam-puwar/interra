import type { EventLogServiceMediator } from '@src/bootstrap';
import type { Resource } from '@intterra/authz';
import {
  describeResource,
  errorResponseSchemas,
  extractCtxFromRequest,
  tenantResolutionMiddleware,
} from '@intterra/http';
import { Type } from '@sinclair/typebox';
import type { FastifyPluginCallback, FastifyRequest } from 'fastify';
import { SERVICE_NAME } from '@src/service-name';
import { v4 as uuidv4 } from 'uuid';
import { UUID } from '@intterra/shared-domain/value-objects';
import { tenantHeaderSchema } from '@intterra/http';
import type { PIIAccessType } from '@domain/entities/pii-access-log.entity';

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

const piiAccessLogListResponseSchema = Type.Object({
  success: Type.Literal(true),
  data: Type.Array(piiAccessLogSchema),
  meta: Type.Object({
    timestamp: Type.String({ format: 'date-time' }),
    correlationId: Type.String(),
    total: Type.Number(),
    page: Type.Number(),
    pageSize: Type.Number(),
  }),
});

export interface ListPIIAccessLogsRouteOptions {
  mediator: EventLogServiceMediator;
}

export const listPIIAccessLogsRoute: FastifyPluginCallback<ListPIIAccessLogsRouteOptions> = (fastify, opts, done) => {
  const { mediator } = opts;

  fastify.route<{
    Querystring: {
      eventLogId?: string;
      principalId?: string;
      accessType?: string;
      minRiskScore?: number;
      startDate?: string;
      endDate?: string;
      page?: number;
      pageSize?: number;
    };
  }>({
    url: '/',
    method: 'GET',
    preHandler: [tenantResolutionMiddleware],
    schema: {
      summary: 'List PII access logs',
      description: 'Lists PII access logs with optional filtering.',
      tags: ['PII Management'],
      security: [{ bearerAuth: [] }],
      headers: tenantHeaderSchema,
      querystring: Type.Object({
        eventLogId: Type.Optional(Type.String({ format: 'uuid' })),
        principalId: Type.Optional(Type.String()),
        accessType: Type.Optional(Type.String()),
        minRiskScore: Type.Optional(Type.Number({ minimum: 0, maximum: 100 })),
        startDate: Type.Optional(Type.String({ format: 'date-time' })),
        endDate: Type.Optional(Type.String({ format: 'date-time' })),
        page: Type.Optional(Type.Number({ minimum: 1, default: 1 })),
        pageSize: Type.Optional(Type.Number({ minimum: 1, maximum: 100, default: 20 })),
      }),
      response: {
        200: piiAccessLogListResponseSchema,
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

      const { accessLogs, total, page, pageSize } = await mediator.execute('pii-access.list', ctx, {
        eventLogId: new UUID(query.eventLogId),
        principalId: new UUID(query.principalId),
        accessType: query.accessType as PIIAccessType,
        minRiskScore: query.minRiskScore,
        dateFrom: query.startDate != null ? new Date(query.startDate) : undefined,
        dateTo: query.endDate != null ? new Date(query.endDate) : undefined,
        page: query.page ?? 1,
        pageSize: query.pageSize ?? 20,
      });

      return reply.send({
        success: true,
        data: accessLogs.map(accessLog => ({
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
          total,
          page,
          pageSize,
        },
      });
    },
  });

  done();
};
