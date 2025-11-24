import type { FastifyPluginAsync } from 'fastify';
import fp from 'fastify-plugin';
import type { IntterraOpenAPIOptions } from './config';

const plugin: FastifyPluginAsync<IntterraOpenAPIOptions> = async (fastify, options) => {
  const {
    info,
    ui: {
      swaggerUI: {
        enabled: swaggerUIEnabled = true,
        routePrefix: swaggerUIRoutePrefix = '/docs',
        indexPrefix: swaggerUIIndexPrefix = '/',
      } = {},
      scalar: { enabled: scalarEnabled = true, routePrefix: scalarRoutePrefix = '/api-reference' } = {},
    } = {},
    security,
    servers,
  } = options;

  await fastify.register(import('@fastify/swagger'), {
    openapi: {
      openapi: '3.1.0',
      info,
      servers: servers ?? [],
      components: {
        securitySchemes: {
          bearerAuth: {
            type: 'http',
            scheme: 'bearer',
            bearerFormat: 'JWT',
          },
        },
      },
      security: security ?? [{ bearerAuth: [] }],
    },
  });

  if (swaggerUIEnabled) {
    await fastify.register(import('@fastify/swagger-ui'), {
      ...(swaggerUIIndexPrefix != null && { indexPrefix: swaggerUIIndexPrefix }),
      routePrefix: swaggerUIRoutePrefix,
      uiConfig: {
        docExpansion: 'list',
        deepLinking: false,
        persistAuthorization: true,
        syntaxHighlight: {
          theme: 'monokai',
          activate: true,
        },
        tryItOutEnabled: true,
        // control model display in the request/response examples
        defaultModelExpandDepth: 2,
        defaultModelRendering: 'example',
        // control the model display in the schema section
        defaultModelsExpandDepth: 0,
        showExtensions: true,
        showCommonExtensions: true,
      },
    });
  }

  if (scalarEnabled) {
    await fastify.register(import('@scalar/fastify-api-reference'), {
      routePrefix: scalarRoutePrefix,
      configuration: {
        title: info.title,
        theme: 'deepSpace',
        layout: 'modern',
      },
    });
  }
};

export default fp(plugin, {
  name: 'intterra-openapi',
});
