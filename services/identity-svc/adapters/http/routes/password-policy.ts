import type { CreatePasswordPolicyPayload } from '@domain/interfaces/password-service';
import type { Resource } from '@intterra/authz';
import { NotFoundError } from '@intterra/errors';
import { describeResource, errorResponseSchemas } from '@intterra/http';
import { Type } from '@sinclair/typebox';
import type { FastifyInstance, FastifyPluginCallback, FastifyRequest } from 'fastify';
import { SERVICE_NAME } from 'service-name';

const createPasswordPolicyRequestDTO = Type.Object({
  minLength: Type.Number({ minimum: 8 }),
  maxLength: Type.Union([Type.Number(), Type.Null()]),
  requireUppercase: Type.Boolean({ default: false }),
  requireLowercase: Type.Boolean({ default: false }),
  requireNumber: Type.Boolean({ default: false }),
  requireSpecialChar: Type.Boolean({ default: false }),
  enforceHistory: Type.Boolean({ default: false }),
  historyCount: Type.Union([Type.Number(), Type.Null()]),
  enableMaxAge: Type.Boolean({ default: false }),
  maxAgeDays: Type.Union([Type.Number(), Type.Null()]),
  enableMinAge: Type.Boolean({ default: false }),
  minAgeDays: Type.Union([Type.Number(), Type.Null()]),
  requireChangeOnFirstLogin: Type.Boolean({ default: false }),
});

const passwordPolicyRoutes: FastifyPluginCallback = (fastify: FastifyInstance) => {
  const { passwordPolicy } = fastify.diContainer;

  // === Create Password Policy ===
  fastify.post<{
    Body: CreatePasswordPolicyPayload;
  }>(
    '/',
    {
      schema: {
        summary: 'Create a new password policy',
        description: 'Creates a new password policy with the provided details.',
        tags: ['password policy'],
        security: [{ bearerAuth: [] }],
        body: createPasswordPolicyRequestDTO,
        response: {
          201: {},
          400: errorResponseSchemas[400],
          401: errorResponseSchemas[401],
          403: errorResponseSchemas[403],
          409: errorResponseSchemas[409],
        },
      },
      config: {
        auth: {
          requires: [
            {
              action: 'passwordPolicy:create',
              resource: (req: FastifyRequest): Resource =>
                describeResource(req, 'passwordPolicy', SERVICE_NAME),
            },
          ],
        },
      },
    },
    async (request, reply) => {
      const { principal } = request;
      const tenantId =
        request.routeOptions.config.auth?.getTenantId?.(request) ?? principal.tenantId;
      const payload = request.body;
      const result = await passwordPolicy.createPasswordPolicy(payload, principal.userId, tenantId);

      return reply.code(201).send(result);
    },
  );

  // Get Password Policy by Tenant Id (Tenant id managed internally)
  fastify.get<{ Params: { id: string } }>(
    '/',
    {
      schema: {
        summary: 'Get Password Policy',
        description: 'Get Password Policy by Tenant Id (Tenant id managed internally)',
        tags: ['groups'],
        security: [{ bearerAuth: [] }],
        response: {
          200: {},
          400: errorResponseSchemas[400],
          401: errorResponseSchemas[401],
          403: errorResponseSchemas[403],
          404: errorResponseSchemas[404],
          409: errorResponseSchemas[409],
        },
      },
      config: {
        auth: {
          requires: [
            {
              action: 'passwordPolicy:read',
              resource: (req: FastifyRequest): Resource => {
                const { id } = (req as { params: { id: string } }).params;
                return {
                  ...describeResource(req, 'passwordPolicy', SERVICE_NAME),
                  id,
                };
              },
            },
          ],
        },
      },
    },
    async (request, reply) => {
      const { principal } = request;
      const tenantId =
        request.routeOptions.config.auth?.getTenantId?.(request) ?? principal.tenantId;

      const { userId } = principal;

      const result = await passwordPolicy.getPasswordPoliciesByTenantId(tenantId, userId);

      if (!result) {
        throw new NotFoundError(`Password policy detials not found`);
      }

      return reply.code(200).send(result);
    },
  );
};

export default passwordPolicyRoutes;
