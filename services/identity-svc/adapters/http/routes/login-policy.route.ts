import type { FastifyInstance, FastifyRequest } from 'fastify';
import { Type, type Static } from '@sinclair/typebox';
import {
  createEntitySchema,
  describeResource,
  errorResponseSchemas,
  tenantHeaderSchema,
  tenantResolutionMiddleware,
} from '@intterra/http';
import type { Resource } from '@intterra/authz';
import { SERVICE_NAME } from 'service-name';
import { transformLoginPolicyToDTO } from '@app/dtos/login-policy';
import type { FastifyPluginCallback } from 'fastify';
import { UUID } from '@intterra/shared-domain/value-objects';
import type { UpdateLoginPolicyPayload } from '@domain/interfaces/login-policy-service';

const lockDurationUnitSchema = Type.Union(
  [
    Type.Literal('MINUTES'),
    Type.Literal('HOURS'),
    Type.Literal('DAYS'),
    Type.Literal('WEEKS'),
    Type.Literal('MONTHS'),
    Type.Literal('YEARS'),
  ],
  { description: 'Time unit for lock duration' },
);

const lockConfigurationSchema = Type.Object({
  duration: Type.Number({ minimum: 1 }),
  durationUnit: lockDurationUnitSchema,
});

const loginPolicyRequestSchema = Type.Object({
  maxFailedAttempts: Type.Number({ minimum: 3, description: 'Maximum login attempts allowed' }),
  lockConfiguration: lockConfigurationSchema,
  loginPolicyName: Type.String(),
  loginPolicyDescription: Type.Optional(Type.String()),
});

const updateLoginPolicyRequestSchema = Type.Object({
  maxFailedAttempts: Type.Number({ minimum: 3, description: 'Maximum login attempts allowed' }),
  lockConfiguration: lockConfigurationSchema,
  loginPolicyName: Type.Optional(Type.String()),
  loginPolicyDescription: Type.Optional(Type.String()),
});

const loginPolicyAttributesSchema = Type.Object({
  tenantId: Type.String({ format: 'uuid' }),
  maxFailedAttempts: Type.Number({ minimum: 3, description: 'Maximum login attempts allowed' }),
  lockConfiguration: lockConfigurationSchema,
  loginPolicyName: Type.String(),
  loginPolicyDescription: Type.Optional(Type.String()),
});

const loginPolicyResponseSchema = createEntitySchema(loginPolicyAttributesSchema);

const tenantParamsSchema = Type.Object({
  tenantId: Type.String({ format: 'uuid' }),
});

const loginPolicyRoutes: FastifyPluginCallback = (fastify: FastifyInstance) => {
  const { loginPolicyService } = fastify.diContainer;

  // === Get login policy ===

  fastify.get<{ Params: Static<typeof tenantParamsSchema> }>(
    '/',
    {
      preHandler: [tenantResolutionMiddleware],
      schema: {
        summary: 'Get Login Policy',
        description: 'Tenant admin can get login policy for their tenant',
        tags: ['login-policy'],
        security: [{ bearerAuth: [] }],
        headers: tenantHeaderSchema,
        params: tenantParamsSchema,
        response: {
          200: loginPolicyResponseSchema,
          400: errorResponseSchemas[400],
          401: errorResponseSchemas[401],
          403: errorResponseSchemas[403],
          404: errorResponseSchemas[404],
        },
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
      } as any,
      config: {
        auth: {
          requires: [
            {
              action: 'login-policy:read',
              resource: (req: FastifyRequest): Resource => describeResource(req, 'login-policy:read', SERVICE_NAME),
            },
          ],
        },
      },
    },
    async (request, reply) => {
      const { principal } = request;
      const { tenantId } = request.params;
      const result = await loginPolicyService.getLoginPolicy(principal, new UUID(tenantId));
      return reply.code(200).send(transformLoginPolicyToDTO(result));
    },
  );

  // === Set login policy ===
  fastify.put<{
    Body: Static<typeof loginPolicyRequestSchema>;
    Params: Static<typeof tenantParamsSchema>;
    Response: Static<typeof loginPolicyResponseSchema>;
  }>(
    '/',
    {
      preHandler: [tenantResolutionMiddleware],
      schema: {
        summary: 'Set Login Policy',
        description: 'Tenant admin can set login policy for their tenant',
        tags: ['login-policy'],
        security: [{ bearerAuth: [] }],
        headers: tenantHeaderSchema,
        params: tenantParamsSchema,
        body: loginPolicyRequestSchema,
        response: {
          200: loginPolicyResponseSchema,
          400: errorResponseSchemas[400],
          401: errorResponseSchemas[401],
          403: errorResponseSchemas[403],
          404: errorResponseSchemas[404],
          409: errorResponseSchemas[409],
        },
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
      } as any,
      config: {
        auth: {
          requires: [
            {
              action: 'login-policy:edit',
              resource: (req: FastifyRequest): Resource => describeResource(req, 'login-policy:edit', SERVICE_NAME),
            },
          ],
        },
      },
    },
    async (request, reply) => {
      const { principal } = request;
      const { tenantId } = request.params;
      const { lockConfiguration, maxFailedAttempts, loginPolicyName, loginPolicyDescription } = request.body;

      const result = await loginPolicyService.setLoginPolicy(principal, {
        tenantId: new UUID(tenantId),
        maxFailedAttempts,
        lockConfiguration,
        loginPolicyName,
        loginPolicyDescription,
      });
      return reply.code(200).send(transformLoginPolicyToDTO(result));
    },
  );

  // === Update login policy ===
  fastify.patch<{
    Body: Static<typeof updateLoginPolicyRequestSchema>;
    Params: Static<typeof tenantParamsSchema>;
    Response: Static<typeof loginPolicyResponseSchema>;
  }>(
    '/',
    {
      preHandler: [tenantResolutionMiddleware],
      schema: {
        summary: 'Update Login Policy',
        description: 'Tenant admin can update login policy for their tenant',
        tags: ['login-policy'],
        security: [{ bearerAuth: [] }],
        headers: tenantHeaderSchema,
        params: tenantParamsSchema,
        body: updateLoginPolicyRequestSchema,
        response: {
          200: loginPolicyResponseSchema,
          400: errorResponseSchemas[400],
          401: errorResponseSchemas[401],
          403: errorResponseSchemas[403],
          404: errorResponseSchemas[404],
        },
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
      } as any,
      config: {
        auth: {
          requires: [
            {
              action: 'login-policy:update',
              resource: (req: FastifyRequest): Resource => describeResource(req, 'login-policy:update', SERVICE_NAME),
            },
          ],
        },
      },
    },
    async (request, reply) => {
      const { principal } = request;
      const { tenantId } = request.params;
      const { lockConfiguration, maxFailedAttempts, loginPolicyName, loginPolicyDescription } = request.body;

      // Build update payload with only defined optional fields
      const updatePayload: UpdateLoginPolicyPayload = {
        tenantId: new UUID(tenantId),
        maxFailedAttempts,
        lockConfiguration,
      };

      if (loginPolicyName !== undefined) {
        updatePayload.loginPolicyName = loginPolicyName;
      }
      if (loginPolicyDescription !== undefined) {
        updatePayload.loginPolicyDescription = loginPolicyDescription;
      }

      const result = await loginPolicyService.updateLoginPolicy(principal, updatePayload);
      return reply.code(200).send(transformLoginPolicyToDTO(result));
    },
  );
};

export default loginPolicyRoutes;
