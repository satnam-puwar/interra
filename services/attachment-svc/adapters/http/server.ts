import type { TypeBoxTypeProvider } from '@fastify/type-provider-typebox';
import { errorHandlerPlugin } from '@intterra/http';
import fastifyAuthn from '@intterra/http/middleware/authn/fastify-authn';
import fastifyAuthz from '@intterra/http/middleware/authz/fastify-authz';
import fastifyEvents from '@intterra/http/middleware/event-log/fastify-events';
import intterraOpenApi from '@intterra/http/openapi';
import type { AttachmentServiceDIContainer, AttachmentServiceMediator } from '@src/bootstrap';
import type { ServiceConfig } from '@src/config';
import { attachmentServiceRoutes } from '@src/features/routes';
import { SERVICE_NAME } from '@src/service-name';
import type { FastifyInstance, FastifyRequest } from 'fastify';
import Fastify from 'fastify';

/**
 * Create the base Fastify instance with Swagger configured. This instance is safe to use for
 * generating OpenAPI specs because no infrastructure plugins are registered yet.
 */
export async function createOpenApiServer({ config }: { config: ServiceConfig }): Promise<FastifyInstance> {
  const fastify = Fastify({
    logger: true,
    pluginTimeout: 20000,
  }).withTypeProvider<TypeBoxTypeProvider>();

  // register open api tooling
  await fastify.register(intterraOpenApi, config.openApi);

  return fastify;
}

async function registerAttachmentPlugins(
  fastify: FastifyInstance,
  {
    config,
    diContainer,
  }: {
    config: ServiceConfig;
    diContainer: AttachmentServiceDIContainer;
  },
): Promise<void> {
  await fastify.register(import('@fastify/multipart'), {
    limits: {
      fileSize: config.fileUploads.maxFileSize,
      files: 1,
    },
  });

  fastify.setErrorHandler(errorHandlerPlugin);

  if (config.cors.allowedOrigins.length === 0) {
    console.warn('ALLOWED_ORIGINS not set, allowing all origins for development');
    await fastify.register(import('@fastify/cors'), {
      origin: true,
      credentials: true,
    });
  } else {
    await fastify.register(import('@fastify/cors'), {
      origin: config.cors.allowedOrigins,
      credentials: true,
    });
  }

  fastify.register(fastifyAuthn, {
    ignoreRoute: (request: FastifyRequest) => {
      // Build a list of ignored route prefixes
      const ignoredPrefixes = ['/health'];

      // ignore swagger if enabled
      const swaggerUIEnabled: boolean = config.openApi.ui?.swaggerUI?.enabled ?? true;
      if (swaggerUIEnabled) {
        const prefix = config.openApi.ui?.swaggerUI?.routePrefix ?? '/docs';
        ignoredPrefixes.push(prefix);
      }

      // ignore scalar if enabled
      const scalarEnabled: boolean = config.openApi.ui?.scalar?.enabled ?? true;
      if (scalarEnabled) {
        const prefix = config.openApi.ui?.scalar?.routePrefix ?? '/api-reference';
        ignoredPrefixes.push(prefix);
      }

      // Ignore authn for health checks
      return ignoredPrefixes.some(prefix => request.url.startsWith(prefix));
    },
  });

  fastify.register(fastifyAuthz, {
    authorizationService: diContainer.authorizationService,
  });

  await fastify.register(fastifyEvents, {
    publisher: diContainer.eventLogPublisher,
    serviceName: SERVICE_NAME,
    logPublishErrors: true,
    throwOnPublishError: false,
  });
}

// Function to build and configure the Fastify server
export async function buildServer(opts: {
  config: ServiceConfig;
  diContainer: AttachmentServiceDIContainer;
  mediator: AttachmentServiceMediator;
}): Promise<FastifyInstance> {
  const fastify = await createOpenApiServer({ config: opts.config });

  await registerAttachmentPlugins(fastify, {
    config: opts.config,
    diContainer: opts.diContainer,
  });

  fastify.register(attachmentServiceRoutes, {
    mediator: opts.mediator,
    urlGenerator: opts.diContainer.urlGenerator,
  });

  fastify.addHook('onClose', async () => {
    await opts.diContainer.dbService?.close();
    await opts.diContainer.eventLogPublisher?.close();
  });

  await fastify.ready();

  return fastify;
}
