import type { PIIAccessLog } from '@domain/entities/pii-access-log.entity';
import {
  errorResponseSchemas,
  extractCtxFromRequest,
  tenantHeaderSchema,
  tenantResolutionMiddleware,
} from '@intterra/http';
import { UUID } from '@intterra/shared-domain/value-objects';
import { Type } from '@sinclair/typebox';
import type { EventLogServiceMediator } from '@src/bootstrap';
import { SERVICE_NAME } from '@src/service-name';
import type { FastifyPluginCallback } from 'fastify';
import { v4 as uuidv4 } from 'uuid';

const logPIIAccessSchema = Type.Object({
  eventLogId: Type.String({ format: 'uuid' }),
  accessType: Type.String({ maxLength: 100 }),
  piiFields: Type.Array(Type.String()),
  accessReason: Type.String({ maxLength: 500 }),
  sessionId: Type.Optional(Type.String()),
  ipAddress: Type.Optional(Type.String()),
  userAgent: Type.Optional(Type.String()),
  correlationId: Type.Optional(Type.String()),
});

const piiAccessLogSchema = Type.Object({
  id: Type.String(),
  eventLogId: Type.String(),
  accessType: Type.Union([
    Type.Literal('view'),
    Type.Literal('decrypt'),
    Type.Literal('export'),
    Type.Literal('modify'),
    Type.Literal('delete'),
    Type.Literal('classify'),
    Type.Literal('anonymize'),
  ]),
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

const piiAccessLogResponseSchema = Type.Object({
  success: Type.Literal(true),
  data: piiAccessLogSchema,
  meta: Type.Object({
    timestamp: Type.String({ format: 'date-time' }),
    correlationId: Type.String(),
  }),
});

export interface LogPIIAccessRouteOptions {
  mediator: EventLogServiceMediator;
}

export const logPIIAccessRoute: FastifyPluginCallback<LogPIIAccessRouteOptions> = (fastify, opts, done) => {
  const { mediator } = opts;

  fastify.route<{
    Body: typeof logPIIAccessSchema.static;
  }>({
    url: '/',
    method: 'POST',
    preHandler: [tenantResolutionMiddleware],
    schema: {
      summary: 'Log PII access',
      description: 'Logs access to personally identifiable information with risk scoring.',
      tags: ['PII Management'],
      security: [{ bearerAuth: [] }],
      headers: tenantHeaderSchema,
      body: logPIIAccessSchema,
      response: {
        201: piiAccessLogResponseSchema,
        400: errorResponseSchemas[400],
        401: errorResponseSchemas[401],
      },
    },
    config: {
      auth: {
        requires: [],
      },
    },
    handler: async (request, reply) => {
      const ctx = extractCtxFromRequest(request, SERVICE_NAME);
      const { body } = request;

      const { accessLog } = await mediator.execute('pii-access.log', ctx, {
        eventLogId: new UUID(body.eventLogId),
        accessType: body.accessType as PIIAccessLog['accessType'],
        piiFields: body.piiFields,
        accessReason: body.accessReason,
        ipAddress: body.ipAddress,
        userAgent: body.userAgent,
        sessionId: body.sessionId,
        correlationId: body.correlationId,
      });

      return reply.code(201).send({
        success: true,
        data: {
          id: accessLog.id.attributes.value,
          eventLogId: accessLog.eventLogId.attributes.value,
          accessType: accessLog.accessType,
          piiFields: accessLog.piiFields,
          principalId: accessLog.principalId.attributes.value,
          tenantId: accessLog.tenantId.attributes.value,
          sessionId: accessLog.sessionId,
          ipAddress: accessLog.ipAddress,
          userAgent: accessLog.userAgent,
          accessReason: accessLog.accessReason,
          riskScore: accessLog.riskScore,
          complianceFlags: accessLog.complianceFlags,
          accessedAt: accessLog.accessedAt.toISOString(),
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
