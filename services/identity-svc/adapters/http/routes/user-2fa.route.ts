import type { FastifyInstance, FastifyPluginCallback, FastifyRequest } from 'fastify';
import { Type, type Static } from '@sinclair/typebox';
import { errorResponseSchemas, describeResource } from '@intterra/http';
import type { Resource } from '@intterra/authz';
import { UUID } from '@intterra/shared-domain/value-objects';
import { SERVICE_NAME } from 'service-name';
import type {
  User2FaRequest,
  UserActivate2FaRequest,
  UserDeactivate2FaRequest,
} from '@domain/interfaces/user-2fa-service';

const activationCodeRequestSchema = Type.Union([
  Type.Object({
    tenantId: Type.String({ format: 'uuid' }),
    userId: Type.String({ format: 'uuid' }),
    method: Type.Literal('email'),
    email: Type.String({ format: 'email' }),
  }),
  Type.Object({
    tenantId: Type.String({ format: 'uuid' }),
    userId: Type.String({ format: 'uuid' }),
    method: Type.Literal('sms'),
  }),
  Type.Object({
    tenantId: Type.String({ format: 'uuid' }),
    userId: Type.String({ format: 'uuid' }),
    method: Type.Literal('authenticator'),
  }),
]);

const activate2faRequestSchema = Type.Union([
  Type.Object({
    tenantId: Type.String({ format: 'uuid' }),
    userId: Type.String({ format: 'uuid' }),
    method: Type.Literal('email'),
    email: Type.String({ format: 'email' }),
    code: Type.String(),
  }),
  Type.Object({
    tenantId: Type.String({ format: 'uuid' }),
    userId: Type.String({ format: 'uuid' }),
    method: Type.Literal('sms'),
    code: Type.String(),
  }),
  Type.Object({
    tenantId: Type.String({ format: 'uuid' }),
    userId: Type.String({ format: 'uuid' }),
    method: Type.Literal('authenticator'),
    code: Type.String(),
    secret: Type.String(),
  }),
]);

const deactivate2faRequestSchema = Type.Object({
  tenantId: Type.String({ format: 'uuid' }),
  userId: Type.String({ format: 'uuid' }),
  method: Type.Union([Type.Literal('email'), Type.Literal('sms'), Type.Literal('authenticator')]),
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
      schema: {
        description: 'Send 2FA activation code to user email ID',
        tags: ['user-2fa'],
        security: [{ bearerAuth: [] }],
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
      const { principal } = request;
      const body: User2FaRequest =
        request.body.method === 'email'
          ? {
              tenantId: new UUID(request.body.tenantId),
              userId: new UUID(request.body.userId),
              method: 'email',
              email: request.body.email,
            }
          : request.body.method === 'sms'
            ? {
                tenantId: new UUID(request.body.tenantId),
                userId: new UUID(request.body.userId),
                method: 'sms',
              }
            : {
                tenantId: new UUID(request.body.tenantId),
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
      schema: {
        description: 'Activate 2FA for a user',
        tags: ['user-2fa'],
        security: [{ bearerAuth: [] }],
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
      const { principal } = request;
      const body: UserActivate2FaRequest =
        request.body.method === 'email'
          ? {
              tenantId: new UUID(request.body.tenantId),
              userId: new UUID(request.body.userId),
              method: 'email',
              email: request.body.email,
              code: request.body.code,
            }
          : request.body.method === 'sms'
            ? {
                tenantId: new UUID(request.body.tenantId),
                userId: new UUID(request.body.userId),
                method: 'sms',
                code: request.body.code,
              }
            : {
                tenantId: new UUID(request.body.tenantId),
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
      schema: {
        description: 'Deactivate 2FA for a user',
        tags: ['user-2fa'],
        security: [{ bearerAuth: [] }],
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
      const { principal } = request;
      const body: UserDeactivate2FaRequest = {
        tenantId: new UUID(request.body.tenantId),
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
