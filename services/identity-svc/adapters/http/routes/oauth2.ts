import type { FastifyInstance, FastifyPluginCallback } from 'fastify';
import { Type } from '@sinclair/typebox';
import type { AuthUrlDTO, ExchangeCodeResponseDTO } from '@app/dtos';
import { allowAnonymous } from '@intterra/http';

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
      config: {
        auth: allowAnonymous,
      },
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
      config: {
        auth: allowAnonymous,
      },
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
    async (request, _reply) => {
      const { code } = request.query;
      const result = await externalUserService.handleCallback({ code });
      return Promise.resolve(result);
    },
  );
};

export default oauth2Routes;
