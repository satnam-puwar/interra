import type { FastifyInstance, FastifyPluginCallback, FastifyRequest } from 'fastify';
import { Type, type Static } from '@sinclair/typebox';
import { errorResponseSchemas, describeResource } from '@intterra/http';
import type { Resource } from '@intterra/authz';
import { SERVICE_NAME } from 'service-name';
import { tenantResolutionMiddleware, tenantHeaderSchema } from '@intterra/http';
import { transformLoginPolicyToDTO } from '@app/dtos/login-policy';
import { UUID } from '@intterra/shared-domain/value-objects';

const loginPolicyRequestSchema = Type.Object({
  maxFailedAttempts: Type.Number({ minimum: 1, description: 'Maximum login attempts allowed' }),
  lockDuration: Type.Number({ minimum: 1 }),
  lockDurationUnit: Type.Union(
    [
      Type.Literal('MINUTES'),
      Type.Literal('HOURS'),
      Type.Literal('DAYS'),
      Type.Literal('WEEKS'),
      Type.Literal('MONTHS'),
      Type.Literal('YEARS'),
    ],
    { description: 'Time unit for lock duration' },
  ),
  loginPolicyName: Type.String(),
  loginPolicyDescription: Type.Optional(Type.String()),
});

const loginPolicyResponseSchema = Type.Object({
  maxFailedAttempts: Type.Number({ minimum: 1, description: 'Maximum login attempts allowed' }),
  lockDuration: Type.Number({ minimum: 1 }),
  lockDurationUnit: Type.Union([
    Type.Literal('MINUTES'),
    Type.Literal('HOURS'),
    Type.Literal('DAYS'),
    Type.Literal('WEEKS'),
    Type.Literal('MONTHS'),
    Type.Literal('YEARS'),
  ]),
  userActionId: Type.Union([Type.String(), Type.Null()]),
});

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
          409: errorResponseSchemas[409],
          404: errorResponseSchemas[404],
        },
      },
      config: {
        auth: {
          requires: [
            {
              action: 'login-policy:get',
              resource: (req: FastifyRequest): Resource => describeResource(req, 'login-policy:get', SERVICE_NAME),
            },
          ],
        },
      },
    },
    async (request, reply) => {
      const { principal } = request;
      const tenantId = new UUID(request.params.tenantId);
      const result = await loginPolicyService.getLoginPolicy(principal, tenantId);
      return reply.code(200).send(transformLoginPolicyToDTO(result));
    },
  );

  // === Set login policy ===
  fastify.post<{ Body: Static<typeof loginPolicyRequestSchema>; Params: Static<typeof tenantParamsSchema> }>(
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
          409: errorResponseSchemas[409],
          404: errorResponseSchemas[404],
        },
      },
      config: {
        auth: {
          requires: [
            {
              action: 'login-policy:create',
              resource: (req: FastifyRequest): Resource => describeResource(req, 'login-policy:create', SERVICE_NAME),
            },
          ],
        },
      },
    },
    async (request, reply) => {
      const { principal } = request;
      const tenantId = new UUID(request.params.tenantId);
      const result = await loginPolicyService.setLoginPolicy(principal, {
        tenantId,
        ...request.body,
      });
      return reply.code(200).send(transformLoginPolicyToDTO(result));
    },
  );
};

export default loginPolicyRoutes;
