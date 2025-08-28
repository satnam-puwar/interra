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
    Querystring: { state: string };
    Reply: AuthUrlDTO;
  }>(
    '/login',
    {
      config: {
        auth: allowAnonymous,
      },
      schema: {
        querystring: {
          type: 'object',
          properties: {
            state: { type: 'string' },
          },
          required: ['state'],
        },
        response: {
          200: authUrlSchemaResponse,
        },
      },
    },
    async (request, _reply) => {
      const { state } = request.query;
      const result = await externalUserService.externalAuthUrl(state);

      return {
        authUrl: result.authUrl,
      };
    },
  );

  // handle callback
  fastify.get<{
    Querystring: { code: string; state: string };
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
            state: { type: 'string' },
          },
          required: ['code', 'state'],
        },
        response: {
          200: exchangeCodeResponseSchema,
        },
      },
    },
    async (request, reply) => {
      console.log('OAuth2 /token endpoint called with code:', request.query);
      const { code, state } = request.query;
      const result = await externalUserService.handleCallback({ code, state });
      const data = Promise.resolve(result);
      reply.redirect(`${(await data).appUrl}auth/callback?token=${(await data).accessToken}`);
    },
  );
};

export default oauth2Routes;
