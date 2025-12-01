import type { Resource } from '@intterra/authz';
import {
  describeResource,
  errorResponseSchemas,
  extractCtxFromRequest,
  tenantHeaderSchema,
  tenantResolutionMiddleware,
} from '@intterra/http';
import { Type } from '@sinclair/typebox';
import type { EventLogServiceMediator } from '@src/bootstrap';
import { SERVICE_NAME } from '@src/service-name';
import type { FastifyPluginCallbackTypebox } from '@fastify/type-provider-typebox';
import type { FastifyRequest } from 'fastify';

const complianceReportSchema = Type.Object({
  startDate: Type.String({ format: 'date-time' }),
  endDate: Type.String({ format: 'date-time' }),
  includeDetails: Type.Optional(Type.Boolean()),
  groupBy: Type.Optional(
    Type.Union([
      Type.Literal('accessType'),
      Type.Literal('accessor'),
      Type.Literal('riskLevel'),
      Type.Literal('complianceStatus'),
    ]),
  ),
});

const getPiiComplianceReportSchema = Type.Object({
  reportId: Type.String(),
  generatedAt: Type.String({ format: 'date-time' }),
  period: Type.Object({
    startDate: Type.String({ format: 'date-time' }),
    endDate: Type.String({ format: 'date-time' }),
  }),
  summary: Type.Object({
    totalAccesses: Type.Number(),
    highRiskAccesses: Type.Number(),
    complianceViolations: Type.Number(),
    averageRiskScore: Type.Number(),
  }),
  details: Type.Optional(
    Type.Array(
      Type.Object({
        accessLogId: Type.String(),
        eventLogId: Type.String(),
        accessorId: Type.String(),
        accessType: Type.String(),
        riskScore: Type.Number(),
        complianceIssues: Type.Array(Type.String()),
        accessedAt: Type.String({ format: 'date-time' }),
      }),
    ),
  ),
});

export interface GetPIIComplianceReportOptions {
  mediator: EventLogServiceMediator;
}

export const getPIIComplianceReportRoute: FastifyPluginCallbackTypebox<GetPIIComplianceReportOptions> = (
  fastify,
  opts,
  done,
) => {
  const { mediator } = opts;

  fastify.route<{
    Body: typeof complianceReportSchema;
  }>({
    url: '/compliance-report',
    method: 'POST',
    preHandler: [tenantResolutionMiddleware],
    schema: {
      summary: 'Generate a PII compliance report',
      description: 'Generates a PII compliance report for a specified period.',
      tags: ['PII Access Logs'],
      security: [{ bearerAuth: [] }],
      headers: tenantHeaderSchema,
      body: complianceReportSchema,
      response: {
        200: getPiiComplianceReportSchema,
        400: errorResponseSchemas[400],
        401: errorResponseSchemas[401],
        403: errorResponseSchemas[403],
        404: errorResponseSchemas[404],
      },
    },
    config: {
      auth: {
        requires: [
          {
            action: 'pii-access-log-report:create',
            resource: (req: FastifyRequest): Resource => describeResource(req, 'pii-access-log', SERVICE_NAME),
          },
        ],
      },
    },
    handler: async (request, reply) => {
      const ctx = extractCtxFromRequest(request, SERVICE_NAME);
      const { body } = request;

      const report = await mediator.execute('pii-access.get-pii-compliance-report', ctx, {
        startDate: body.startDate,
        endDate: body.endDate,
        includeDetails: body.includeDetails,
        groupBy: body.groupBy,
      });

      return reply.send(report);
    },
  });

  done();
};
