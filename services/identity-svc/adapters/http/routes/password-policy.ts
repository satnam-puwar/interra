import { transformPasswordPolicyToDTO } from '@app/dtos/passwordPolicy';
import type { UpdatePasswordPolicyPayload } from '@domain/interfaces/password-service';
import type { Resource } from '@intterra/authz';
import { NotFoundError } from '@intterra/errors';
import { createEntitySchema, describeResource, errorResponseSchemas } from '@intterra/http';
import { UUID } from '@intterra/shared-domain/value-objects/uuid';
import { Type } from '@sinclair/typebox';
import type { FastifyInstance, FastifyPluginCallback, FastifyRequest } from 'fastify';
import { SERVICE_NAME } from 'service-name';

const updatePasswordPolicyRequestDTO = Type.Object({
  minLength: Type.Number({ minimum: 8 }),
  maxLength: Type.Number({ minimum: 8, maximum: 256 }),

  requireUppercase: Type.Boolean({ default: false }),
  requireLowercase: Type.Boolean({ default: false }),
  requireNumber: Type.Boolean({ default: false }),
  requireSpecialChar: Type.Boolean({ default: false }),

  history: Type.Object({
    enabled: Type.Boolean({ default: false }),
    count: Type.Optional(Type.Number({ minimum: 1, maximum: 24 })),
  }),

  maxAge: Type.Object({
    enabled: Type.Boolean({ default: false }),
    days: Type.Optional(Type.Number({ minimum: 1, maximum: 365 })),
  }),

  minAge: Type.Object({
    enabled: Type.Boolean({ default: false }),
    days: Type.Optional(Type.Number({ minimum: 1, maximum: 90 })),
  }),

  requireChangeOnFirstLogin: Type.Boolean({ default: false }),
  id: Type.String({ format: 'uuid' }),
});

const passwordPolicyDetails = createEntitySchema(updatePasswordPolicyRequestDTO);

const passwordPolicyRoutes: FastifyPluginCallback = (fastify: FastifyInstance) => {
  const { passwordPolicy } = fastify.diContainer;

  // === Update Password Policy ===
  fastify.put<{
    Body: UpdatePasswordPolicyPayload;
    Params: { tenantId: string };
  }>(
    '/',
    {
      schema: {
        summary: 'Update password policy',
        description:
          'Updates an existing password policy. Note: A default policy is automatically created on first GET if none exists.',
        tags: ['Password Policy'],
        security: [{ bearerAuth: [] }],
        body: updatePasswordPolicyRequestDTO,
        params: Type.Object({
          tenantId: Type.String({ format: 'uuid' }),
        }),
        response: {
          200: passwordPolicyDetails,
          400: errorResponseSchemas[400],
          401: errorResponseSchemas[401],
          403: errorResponseSchemas[403],
        },
      },
      config: {
        auth: {
          requires: [
            {
              action: 'password-policy:update',
              resource: (req: FastifyRequest): Resource =>
                describeResource(req, 'passwordPolicy', SERVICE_NAME),
            },
          ],
        },
      },
    },
    async (request, reply) => {
      const { principal } = request;
      const { tenantId } = request.params;
      const payload = request.body;
      const result = await passwordPolicy.updatePasswordPolicy(
        payload,
        principal,
        new UUID(tenantId),
      );

      return reply.code(200).send(transformPasswordPolicyToDTO(result));
    },
  );

  // Get Password Policy by Tenant Id (Tenant id managed internally)
  fastify.get<{ Params: { tenantId: string } }>(
    '/',
    {
      schema: {
        summary: 'View Password Policy as per Tenant',
        description: 'Get Password Policy by Tenant Id (Tenant id managed internally)',
        tags: ['Password Policy'],
        security: [{ bearerAuth: [] }],
        params: Type.Object({
          tenantId: Type.String({ format: 'uuid' }),
        }),
        response: {
          200: passwordPolicyDetails,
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
              action: 'tenant:read',
              resource: (req: FastifyRequest): Resource => {
                return {
                  ...describeResource(req, 'passwordPolicy', SERVICE_NAME),
                };
              },
            },
          ],
        },
      },
    },
    async (request, reply) => {
      const { principal } = request;
      const { tenantId } = request.params;

      const result = await passwordPolicy.getPasswordPoliciesByTenantId(
        new UUID(tenantId),
        principal,
      );

      if (result === null) {
        throw new NotFoundError(`Password policy details not found`);
      }

      return reply.code(200).send(transformPasswordPolicyToDTO(result));
    },
  );
};

export default passwordPolicyRoutes;
