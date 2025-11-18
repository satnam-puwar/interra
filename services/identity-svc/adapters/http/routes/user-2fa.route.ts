import type { FastifyInstance, FastifyPluginCallback, FastifyRequest } from 'fastify';
import { Type, type Static } from '@sinclair/typebox';
import { errorResponseSchemas, describeResource, tenantResolutionMiddleware, tenantHeaderSchema } from '@intterra/http';
import type { Resource } from '@intterra/authz';
import { UUID } from '@intterra/shared-domain/value-objects';
import { SERVICE_NAME } from 'service-name';
import type {
  User2FaRequest,
  UserActivate2FaRequest,
  UserDeactivate2FaRequest,
} from '@domain/interfaces/user-2fa-service';
import { BadValueError } from '@intterra/errors';

const activationCodeRequestSchema = Type.Union([
  Type.Object({
    userId: Type.String({ format: 'uuid' }),
    method: Type.Literal('email'),
    email: Type.String({ format: 'email' }),
  }),
  Type.Object({
    userId: Type.String({ format: 'uuid' }),
    method: Type.Literal('authenticator'),
  }),
]);

const activate2faRequestSchema = Type.Union([
  Type.Object({
    userId: Type.String({ format: 'uuid' }),
    method: Type.Literal('email'),
    email: Type.String({ format: 'email' }),
    code: Type.String(),
  }),
  Type.Object({
    userId: Type.String({ format: 'uuid' }),
    method: Type.Literal('authenticator'),
    code: Type.String(),
    secret: Type.String(),
  }),
]);

const deactivate2faRequestSchema = Type.Object({
  userId: Type.String({ format: 'uuid' }),
  method: Type.Union([Type.Literal('email'), Type.Literal('authenticator')]),
  code: Type.String(),
});

const user2FaRoutes: FastifyPluginCallback = (fastify: FastifyInstance) => {
  const { user2FaService } = fastify.diContainer;

  // Fusion auth 2FA setup will be handled in a separate task

  // === Send 2FA activation code in user email ID ===
  fastify.post<{
    Body: Static<typeof activationCodeRequestSchema>;
  }>(
    '/send-code',
    {
      preHandler: [tenantResolutionMiddleware],
      schema: {
        description: 'Send 2FA activation code to user email ID',
        tags: ['user-2fa'],
        security: [{ bearerAuth: [] }],
        headers: tenantHeaderSchema,
        body: activationCodeRequestSchema,
        response: {
          200: Type.Object({
            message: Type.String(),
            secret: Type.Optional(Type.String()),
            secretBase32Encoded: Type.Optional(
              Type.String({ description: 'Base32 encoded secret for authenticator app (frontend generates QR code)' }),
            ),
          }),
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
              action: '2fa-activation-code:create',
              resource: (req: FastifyRequest): Resource =>
                describeResource(req, '2fa-activation-code:create', SERVICE_NAME),
            },
          ],
        },
      },
    },
    async (request, reply) => {
      const { principal, resolvedTenantId } = request;
      if (!resolvedTenantId?.attributes.value) {
        throw new BadValueError('Tenant ID could not be resolved from the request');
      }
      const body: User2FaRequest =
        request.body.method === 'email'
          ? {
              tenantId: resolvedTenantId,
              userId: new UUID(request.body.userId),
              method: 'email',
              email: request.body.email,
            }
          : {
              tenantId: resolvedTenantId,
              userId: new UUID(request.body.userId),
              method: 'authenticator',
            };
      const result = await user2FaService.send2FaCode(principal, body);
      // Ensure we return the full result including secret fields
      return reply.code(200).send(result);
    },
  );

  // === Activate 2FA  ===
  fastify.post<{
    Body: Static<typeof activate2faRequestSchema>;
  }>(
    '/activate',
    {
      preHandler: [tenantResolutionMiddleware],
      schema: {
        description: 'Activate 2FA for a user',
        tags: ['user-2fa'],
        security: [{ bearerAuth: [] }],
        headers: tenantHeaderSchema,
        body: activate2faRequestSchema,
        response: {
          200: Type.Object({
            message: Type.String(),
            twoFactorId: Type.Optional(Type.String()),
            code: Type.Optional(Type.String()),
          }),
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
              action: '2fa-activation:create',
              resource: (req: FastifyRequest): Resource => describeResource(req, '2fa-activation:create', SERVICE_NAME),
            },
          ],
        },
      },
    },
    async (request, reply) => {
      const { principal, resolvedTenantId } = request;
      if (!resolvedTenantId?.attributes.value) {
        throw new BadValueError('Tenant ID could not be resolved from the request');
      }
      const body: UserActivate2FaRequest =
        request.body.method === 'email'
          ? {
              tenantId: resolvedTenantId,
              userId: new UUID(request.body.userId),
              method: 'email',
              email: request.body.email,
              code: request.body.code,
            }
          : {
              tenantId: resolvedTenantId,
              userId: new UUID(request.body.userId),
              method: 'authenticator',
              code: request.body.code,
              secret: request.body.secret,
            };
      const result = await user2FaService.activate2Fa(principal, body);
      return reply.code(200).send(result);
    },
  );

  // === de-activate 2FA  ===
  fastify.post<{
    Body: Static<typeof deactivate2faRequestSchema>;
  }>(
    '/deactivate',
    {
      preHandler: [tenantResolutionMiddleware],
      schema: {
        description: 'Deactivate 2FA for a user',
        tags: ['user-2fa'],
        security: [{ bearerAuth: [] }],
        headers: tenantHeaderSchema,
        body: deactivate2faRequestSchema,
        response: {
          200: Type.Object({ message: Type.String() }),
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
              action: '2fa-deactivation:delete',
              resource: (req: FastifyRequest): Resource =>
                describeResource(req, '2fa-deactivation:delete', SERVICE_NAME),
            },
          ],
        },
      },
    },
    async (request, reply) => {
      const { principal, resolvedTenantId } = request;
      if (!resolvedTenantId?.attributes.value) {
        throw new BadValueError('Tenant ID could not be resolved from the request');
      }
      const body: UserDeactivate2FaRequest = {
        tenantId: resolvedTenantId,
        userId: new UUID(request.body.userId),
        method: request.body.method,
        code: request.body.code,
      };
      const result = await user2FaService.deactivate2Fa(principal, body);
      return reply.code(200).send({ message: result });
    },
  );
};

export default user2FaRoutes;
