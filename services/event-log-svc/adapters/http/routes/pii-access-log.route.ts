import type { IPIIAccessLogService } from '@domain/interfaces/pii-access-log-service';
import type { Resource } from '@intterra/authz';
import { describeResource, tenantResolutionMiddleware } from '@intterra/http';
import { Type } from '@sinclair/typebox';
import type { FastifyInstance, FastifyRequest, RouteOptions } from 'fastify';
import { SERVICE_NAME } from 'service-name';
import { tenantHeaderSchema } from '../schemas/header.schema';
import type { AuthenticatedRequest } from '../schemas/request.schema';
import { NotFoundError } from '@intterra/errors';

// Request/Response schemas
const logPIIAccessSchema = Type.Object({
  eventLogId: Type.String({ format: 'uuid' }),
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
  accessReason: Type.Optional(Type.String({ minLength: 1, maxLength: 1000 })),
  ipAddress: Type.Optional(Type.String()),
  userAgent: Type.Optional(Type.String()),
  sessionId: Type.Optional(Type.String()),
  correlationId: Type.Optional(Type.String()),
  riskScore: Type.Optional(Type.Number({ minimum: 0, maximum: 100 })),
  complianceFlags: Type.Optional(Type.Record(Type.String(), Type.Any())),
});

const getPIIAccessLogsSchema = Type.Object({
  eventLogId: Type.Optional(Type.String({ format: 'uuid' })),
  principalId: Type.Optional(Type.String({ format: 'uuid' })),
  accessType: Type.Optional(
    Type.Union([
      Type.Literal('view'),
      Type.Literal('decrypt'),
      Type.Literal('export'),
      Type.Literal('modify'),
      Type.Literal('delete'),
      Type.Literal('classify'),
      Type.Literal('anonymize'),
    ]),
  ),
  piiField: Type.Optional(Type.String()),
  dateFrom: Type.Optional(Type.String({ format: 'date-time' })),
  dateTo: Type.Optional(Type.String({ format: 'date-time' })),
  minRiskScore: Type.Optional(Type.Number({ minimum: 0, maximum: 100 })),
  maxRiskScore: Type.Optional(Type.Number({ minimum: 0, maximum: 100 })),
  complianceFlag: Type.Optional(Type.String()),
  limit: Type.Optional(Type.Number({ minimum: 1, maximum: 100 })),
  cursor: Type.Optional(Type.String()),
  sortOrder: Type.Optional(Type.Union([Type.Literal('asc'), Type.Literal('desc')])),
});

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

export function piiAccessLogRoutes(
  fastify: FastifyInstance,
  piiAccessLogService: IPIIAccessLogService,
): void {
  // Log PII access
  const logPIIAccessRoute: RouteOptions = {
    method: 'POST',
    url: '/pii-access-logs',
    preHandler: [tenantResolutionMiddleware],
    schema: {
      summary: 'Log PII Access',
      description: 'Logs an access event for PII data by a principal.',
      tags: ['PII Access Logs'],
      security: [{ bearerAuth: [] }],
      body: logPIIAccessSchema,
      headers: tenantHeaderSchema,
      response: {
        201: Type.Object({
          id: Type.String(),
          tenantId: Type.String(),
          eventLogId: Type.String(),
          accessorId: Type.String(),
          accessType: Type.String(),
          riskScore: Type.Number(),
          accessedAt: Type.String({ format: 'date-time' }),
        }),
      },
    },
    config: {
      auth: {
        requires: [
          {
            action: 'pii-access-log:create',
            resource: (req: FastifyRequest): Resource =>
              describeResource(req, 'pii-access-log', SERVICE_NAME),
          },
        ],
      },
    },
    handler: async (request, reply) => {
      const { principal, resolvedTenantId } = request as AuthenticatedRequest;
      const body = request.body as typeof logPIIAccessSchema.static;

      const accessLog = await piiAccessLogService.logAccess(
        {
          ...body,
          tenantId: resolvedTenantId.attributes.value,
          principalId: principal.userId.attributes.value,
        },
        {
          principalId: principal.userId.attributes.value,
          tenantId: resolvedTenantId.attributes.value,
        },
      );

      return reply.code(201).send(accessLog);
    },
  };

  // Get PII access logs
  const getPIIAccessLogsRoute: RouteOptions = {
    method: 'GET',
    url: '/pii-access-logs',
    preHandler: [tenantResolutionMiddleware],
    schema: {
      summary: 'Get PII Access Logs',
      description: 'Retrieves PII access logs based on query parameters.',
      tags: ['PII Access Logs'],
      security: [{ bearerAuth: [] }],
      querystring: getPIIAccessLogsSchema,
      headers: tenantHeaderSchema,
      response: {
        200: Type.Object({
          items: Type.Array(
            Type.Object({
              id: Type.String(),
              tenantId: Type.String(),
              eventLogId: Type.String(),
              principalId: Type.String(),
              accessType: Type.String(),
              accessReason: Type.String(),
              piiFields: Type.Array(Type.String()),
              riskScore: Type.Number(),
              complianceFlags: Type.Optional(
                Type.Object({
                  gdpr: Type.Optional(
                    Type.Object({
                      articleApplies: Type.Array(Type.String()),
                      requiresNotification: Type.Boolean(),
                      retentionRequired: Type.Boolean(),
                    }),
                  ),
                  ccpa: Type.Optional(
                    Type.Object({
                      accessLogged: Type.Boolean(),
                      consumerRightsMayApply: Type.Boolean(),
                    }),
                  ),
                  riskAssessment: Type.Optional(
                    Type.Object({
                      score: Type.Number(),
                      level: Type.String(),
                      alertRequired: Type.Boolean(),
                    }),
                  ),
                }),
              ),
              accessedAt: Type.String({ format: 'date-time' }),
            }),
          ),
          totalCount: Type.Number(),
          hasNextPage: Type.Boolean(),
          nextCursor: Type.Optional(Type.String()),
        }),
      },
    },
    config: {
      auth: {
        requires: [
          {
            action: 'pii-access-log:read',
            resource: (req: FastifyRequest): Resource =>
              describeResource(req, 'pii-access-log', SERVICE_NAME),
          },
        ],
      },
    },
    handler: async (request, reply) => {
      const { principal, resolvedTenantId } = request as AuthenticatedRequest;
      const queryParams = request.query as typeof getPIIAccessLogsSchema.static;

      // Convert date strings to Date objects if present
      const searchCriteria: Record<string, unknown> = {};

      if (queryParams.eventLogId != null) searchCriteria.eventLogId = queryParams.eventLogId;
      if (queryParams.principalId != null) searchCriteria.principalId = queryParams.principalId;
      if (queryParams.accessType != null) searchCriteria.accessType = queryParams.accessType;
      if (queryParams.piiField != null) searchCriteria.piiField = queryParams.piiField;
      if (queryParams.minRiskScore != null) searchCriteria.minRiskScore = queryParams.minRiskScore;
      if (queryParams.maxRiskScore != null) searchCriteria.maxRiskScore = queryParams.maxRiskScore;
      if (queryParams.complianceFlag != null)
        searchCriteria.complianceFlag = queryParams.complianceFlag;
      if (queryParams.limit != null) searchCriteria.limit = queryParams.limit;
      if (queryParams.cursor != null) searchCriteria.cursor = queryParams.cursor;
      if (queryParams.sortOrder != null) searchCriteria.sortOrder = queryParams.sortOrder;

      if (queryParams.dateFrom != null && queryParams.dateFrom.length > 0) {
        searchCriteria.dateFrom = new Date(queryParams.dateFrom);
      }
      if (queryParams.dateTo != null && queryParams.dateTo.length > 0) {
        searchCriteria.dateTo = new Date(queryParams.dateTo);
      }

      const result = await piiAccessLogService.getAccessLogs(
        searchCriteria,
        principal,
        resolvedTenantId,
      );

      return reply.send(result);
    },
  };

  // Get PII access log by ID
  const getPIIAccessLogByIdRoute: RouteOptions = {
    method: 'GET',
    url: '/pii-access-logs/:id',
    preHandler: [tenantResolutionMiddleware],
    schema: {
      summary: 'Get PII Access Log by ID',
      description: 'Retrieves a specific PII access log by its ID.',
      tags: ['PII Access Logs'],
      security: [{ bearerAuth: [] }],
      params: Type.Object({
        id: Type.String({ format: 'uuid' }),
      }),
      headers: tenantHeaderSchema,
    },
    config: {
      auth: {
        requires: [
          {
            action: 'pii-access-log:read',
            resource: (req: FastifyRequest): Resource =>
              describeResource(req, 'pii-access-log', SERVICE_NAME),
          },
        ],
      },
    },
    handler: async (request, reply) => {
      const { principal, resolvedTenantId } = request as AuthenticatedRequest;
      const { id } = request.params as { id: string };

      const accessLog = await piiAccessLogService.getAccessLogById(id, principal, resolvedTenantId);

      if (!accessLog) {
        throw new NotFoundError(`PII access log not found with id: ${id}`);
      }

      return reply.send(accessLog);
    },
  };

  // Generate compliance report
  const generateComplianceReportRoute: RouteOptions = {
    method: 'POST',
    url: '/pii-access-logs/compliance-report',
    preHandler: [tenantResolutionMiddleware],
    schema: {
      summary: 'Generate Compliance Report',
      description: 'Generates a compliance report for PII access logs.',
      tags: ['PII Access Logs'],
      security: [{ bearerAuth: [] }],
      headers: tenantHeaderSchema,
      body: complianceReportSchema,
      response: {
        200: Type.Object({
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
        }),
      },
    },
    config: {
      auth: {
        requires: [
          {
            action: 'pii-access-log-report:create',
            resource: (req: FastifyRequest): Resource =>
              describeResource(req, 'pii-access-log', SERVICE_NAME),
          },
        ],
      },
    },
    handler: async (request, reply) => {
      const { principal, resolvedTenantId } = request as AuthenticatedRequest;
      const body = request.body as typeof complianceReportSchema.static;

      const report = await piiAccessLogService.generateComplianceReport(
        body,
        principal,
        resolvedTenantId,
      );

      return reply.send(report);
    },
  };

  // Get audit trail for specific event log
  const getAuditTrailRoute: RouteOptions = {
    method: 'GET',
    url: '/event-logs/:eventLogId/pii-audit-trail',
    preHandler: [tenantResolutionMiddleware],
    schema: {
      summary: 'Get PII Audit Trail for Event Log',
      description: 'Retrieves the PII audit trail for a specific event log.',
      tags: ['PII Access Logs'],
      security: [{ bearerAuth: [] }],
      params: Type.Object({
        eventLogId: Type.String({ format: 'uuid' }),
      }),
      headers: tenantHeaderSchema,
      querystring: Type.Object({
        includeSystemAccess: Type.Optional(Type.Boolean()),
        sortOrder: Type.Optional(Type.Union([Type.Literal('asc'), Type.Literal('desc')])),
      }),
    },
    config: {
      auth: {
        requires: [
          {
            action: 'pii-access-log-report:read',
            resource: (req: FastifyRequest): Resource =>
              describeResource(req, 'pii-access-log', SERVICE_NAME),
          },
        ],
      },
    },
    handler: async (request, reply) => {
      const { principal, resolvedTenantId } = request as AuthenticatedRequest;
      const { eventLogId } = request.params as { eventLogId: string };
      const query = request.query as { includeSystemAccess?: boolean; sortOrder?: 'asc' | 'desc' };

      const auditTrail = await piiAccessLogService.getAuditTrail(
        eventLogId,
        query,
        principal,
        resolvedTenantId,
      );

      return reply.send(auditTrail);
    },
  };

  // Register routes
  fastify.route(logPIIAccessRoute);
  fastify.route(getPIIAccessLogsRoute);
  fastify.route(getPIIAccessLogByIdRoute);
  fastify.route(generateComplianceReportRoute);
  fastify.route(getAuditTrailRoute);
}
