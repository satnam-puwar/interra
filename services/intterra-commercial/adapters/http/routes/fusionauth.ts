import type { FastifyInstance, FastifyPluginCallback } from 'fastify';
import { Type } from '@sinclair/typebox';
import type {
  AuthUrlDTO,
  ExchangeCodeResponseDTO
} from '@app/dtos';

import { createAuthMiddleware, getAuthenticatedUser } from '../middleware/auth-middleware';

const authenticate = createAuthMiddleware();


const exchangeCodeResponseSchema = Type.Object({
  accessToken: Type.String(),
  email: Type.String(),
  userId: Type.String(),
});

const authUrlSchemaResponse = Type.Object({
  authUrl: Type.String()
});

// const successResponseSchema = Type.Object({
//   message: Type.String(),
//   success: Type.Boolean(),
// });

const fusionAuthRoutes: FastifyPluginCallback = (fastify: FastifyInstance) => {

  const { fusionUserService } = fastify.diContainer;
  // login
  fastify.get<{
    Reply: AuthUrlDTO;
  }>(
    '/login',
    {
      schema: {
        response: {
          200: authUrlSchemaResponse,
        },
      },
    },
    async (_request, _reply) => {
      const result = await fusionUserService.fusionAuthUrl();

      return {
        authUrl: result.authUrl
      };
    }
  );

  // handle callback
  fastify.get<{
    Querystring: { code: string };
    Reply: ExchangeCodeResponseDTO;
  }>(
    '/callback',
    {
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
      const result = await fusionUserService.handleCallback({ code });
      return Promise.resolve(result);
    }
  );

  fastify.get('/users', {
    preHandler: authenticate // Simple token validation
  }, async (request, _reply) => {
    const user = getAuthenticatedUser(request);
    console.log("user=====>", user);

    // Your business logic here
    return { message: 'Users retrieved successfully' };
  });

};

// Export the authentication routes for use in the Fastify server.
export default fusionAuthRoutes;