import type { FastifyInstance, FastifyPluginCallback } from 'fastify';
import { Type } from '@sinclair/typebox';
import type { AuthUrlDTO, ExchangeCodeResponseDTO } from '@app/dtos';

const exchangeCodeResponseSchema = Type.Object({
  accessToken: Type.String(),
  email: Type.String(),
  userId: Type.String(),
});

const authUrlSchemaResponse = Type.Object({
  authUrl: Type.String(),
});

const oauth2Routes: FastifyPluginCallback = (fastify: FastifyInstance) => {
  const { externalUserService } = fastify.diContainer;

  fastify.get<{
    Reply: AuthUrlDTO;
  }>(
    '/login',
    {
      config: { skipAuth: true },
      schema: {
        response: {
          200: authUrlSchemaResponse,
        },
      },
    },
    async (_request, _reply) => {
      const result = await externalUserService.externalAuthUrl();

      return {
        authUrl: result.authUrl,
      };
    },
  );

  // handle callback
  fastify.get<{
    Querystring: { code: string };
    Reply: ExchangeCodeResponseDTO;
  }>(
    '/token',
    {
      config: { skipAuth: true },
      schema: {
        querystring: {
          type: 'object',
          properties: {
            code: { type: 'string' },
          },
          required: ['code'],
        },
        response: {
          200: exchangeCodeResponseSchema,
        },
      },
    },
    async (request, reply) => {
      const { code } = request.query;
      const result = await externalUserService.handleCallback({ code });
      const data = Promise.resolve(result);
      reply.redirect(`${(await data).appUrl}auth/callback?token=${(await data).accessToken}`);
    },
  );
};

export default oauth2Routes;
