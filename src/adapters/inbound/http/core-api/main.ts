import Fastify from 'fastify';
import type { TypeBoxTypeProvider } from '@fastify/type-provider-typebox';
import { Type } from '@sinclair/typebox';

const fastify = Fastify({
  logger: true
}).withTypeProvider<TypeBoxTypeProvider>()
  .register(import('@fastify/swagger'), {
    openapi: {
      openapi: '3.1.0',
      info: {
        title: 'Project Horizon',
        version: '1.0.0'
      }
    }
  });
await fastify.register(import('@fastify/swagger-ui'), {
  routePrefix: '/documentation',
  uiConfig: {
    docExpansion: 'full',
    deepLinking: false
  }
});

fastify.get('/',
  {
    schema: {
      querystring: Type.Object({
        test: Type.String()
      }),
      response: {
        200: Type.Object({ hello: Type.String() })
      }
    }
  },
  async (request, reply) => {
    reply.type('application/json').code(200);
    fastify.log.info(request.query);
    return { hello: '123h' };
  });

await fastify.ready();
fastify.swagger();

fastify.listen({ port: 3000 }, (err, address) => {
  if (err) throw err;

  fastify.log.info(`Server is now listening on ${address}`);
});
