import type { FastifyInstance, FastifyPluginCallback } from 'fastify';
import { Type } from '@sinclair/typebox';
import { getAuthenticatedUser } from '@intterra/http/middleware/authn/fastify-authn';
import { UUID } from '@intterra/shared-domain/value-objects';
import type { TermsAndConditions } from '@domain/entities/terms-and-conditions';

// Schemas for Terms & Conditions responses
const termsAndConditionsSchema = Type.Object({
  id: Type.String({ format: 'uuid' }),
  createdAt: Type.String({ format: 'date-time' }),
  updatedAt: Type.String({ format: 'date-time' }),
  attributes: Type.Object({
    tenantId: Type.String(),
    version: Type.String(),
    locale: Type.String(),
    title: Type.String(),
    bodyHtml: Type.String(),
    effectiveAt: Type.String({ format: 'date-time' }),
    isActive: Type.Boolean(),
  }),
});

const tenantTncSettingsSchema = Type.Object({
  id: Type.String({ format: 'uuid' }),
  createdAt: Type.String({ format: 'date-time' }),
  updatedAt: Type.String({ format: 'date-time' }),
  attributes: Type.Object({
    tenantId: Type.String(),
    isEnabled: Type.Boolean(),
    lastUpdatedBy: Type.Union([Type.String({ format: 'uuid' }), Type.Null()]),
    updatedAt: Type.Union([Type.String({ format: 'date-time' }), Type.Null()]),
  }),
});

const termsListSchema = Type.Array(termsAndConditionsSchema);

// Query schema for locale parameter
const localeQuerySchema = Type.Object({
  locale: Type.Optional(Type.String({ default: 'en' })),
});

// Error response schemas
const errorResponseSchemas = {
  400: Type.Object({
    statusCode: Type.Number(),
    error: Type.String(),
    message: Type.String(),
  }),
  401: Type.Object({
    statusCode: Type.Number(),
    error: Type.String(),
    message: Type.String(),
  }),
  404: Type.Object({
    statusCode: Type.Number(),
    error: Type.String(),
    message: Type.String(),
  }),
  500: Type.Object({
    statusCode: Type.Number(),
    error: Type.String(),
    message: Type.String(),
  }),
};

const termsAndConditionsRoutes: FastifyPluginCallback = (fastify: FastifyInstance) => {
  const { termsAndConditionsService } = fastify.diContainer;

  // GET /terms-and-conditions/latest?locale=en
  // Get the latest active Terms & Conditions for the authenticated user's tenant
  fastify.get<{
    Querystring: { locale?: string };
  }>(
    '/latest',
    {
      schema: {
        description: 'Get the latest Terms & Conditions for the authenticated user\'s tenant',
        tags: ['Terms & Conditions'],
        querystring: localeQuerySchema,
        response: {
          200: Type.Union([termsAndConditionsSchema, Type.Null()]),
          401: errorResponseSchemas[401],
          500: errorResponseSchemas[500],
        },
      },
    },
    async (request, reply) => {
      try {
        const { tenantId } = getAuthenticatedUser(request);
        const locale = request.query.locale || 'en';

        const terms = await termsAndConditionsService.getLatestTerms(
          tenantId,
          locale,
        );

        if (!terms) {
          return reply.code(200).send(null);
        }

        return reply.code(200).send({
          id: terms.id.attributes.value,
          createdAt: terms.createdAt.toISOString(),
          updatedAt: terms.updatedAt.toISOString(),
          attributes: {
            tenantId: terms.attributes.tenantId,
            version: terms.attributes.version,
            locale: terms.attributes.locale,
            title: terms.attributes.title,
            bodyHtml: terms.attributes.bodyHtml,
            effectiveAt: terms.attributes.effectiveAt.toISOString(),
            isActive: terms.attributes.isActive,
          },
        });
      } catch (error) {
        request.log.error(error, 'Error fetching latest Terms & Conditions');
        throw error;
      }
    },
  );

  // GET /terms-and-conditions/:id
  // Get specific Terms & Conditions by ID
  fastify.get<{
    Params: { id: string };
  }>(
    '/:id',
    {
      schema: {
        description: 'Get Terms & Conditions by ID',
        tags: ['Terms & Conditions'],
        params: Type.Object({
          id: Type.String({ format: 'uuid' }),
        }),
        response: {
          200: termsAndConditionsSchema,
          401: errorResponseSchemas[401],
          404: errorResponseSchemas[404],
          500: errorResponseSchemas[500],
        },
      },
    },
    async (request, reply) => {
      try {
        const termsId = new UUID(request.params.id);
        const terms = await termsAndConditionsService.getTermsById(termsId);

        if (!terms) {
          return reply.code(404).send({
            statusCode: 404,
            error: 'Not Found',
            message: `Terms and Conditions with ID ${request.params.id} not found`,
          });
        }

        return reply.code(200).send({
          id: terms.id.attributes.value,
          createdAt: terms.createdAt.toISOString(),
          updatedAt: terms.updatedAt.toISOString(),
          attributes: {
            tenantId: terms.tenantId,
            version: terms.version,
            locale: terms.locale,
            title: terms.title,
            bodyHtml: terms.bodyHtml,
            effectiveAt: terms.effectiveAt.toISOString(),
            isActive: terms.isActive,
          },
        });
      } catch (error) {
        request.log.error(error, `Error fetching Terms & Conditions with ID ${request.params.id}`);
        throw error;
      }
    },
  );

  // GET /terms-and-conditions
  // Get all Terms & Conditions for the authenticated user's tenant
  fastify.get(
    '/',
    {
      schema: {
        description: 'Get all Terms & Conditions for the authenticated user\'s tenant',
        tags: ['Terms & Conditions'],
        response: {
          200: termsListSchema,
          401: errorResponseSchemas[401],
          500: errorResponseSchemas[500],
        },
      },
    },
    async (request, reply) => {
      try {
        const { tenantId } = getAuthenticatedUser(request);

        const termsList = await termsAndConditionsService.getAllTerms(tenantId);

        const transformedTerms = termsList.map((terms: TermsAndConditions) => ({
          id: terms.id.attributes.value,
          createdAt: terms.createdAt.toISOString(),
          updatedAt: terms.updatedAt.toISOString(),
          attributes: {
            tenantId: terms.tenantId,
            version: terms.version,
            locale: terms.locale,
            title: terms.title,
            bodyHtml: terms.bodyHtml,
            effectiveAt: terms.effectiveAt.toISOString(),
            isActive: terms.isActive,
          },
        }));

        return reply.code(200).send(transformedTerms);
      } catch (error) {
        request.log.error(error, 'Error fetching Terms & Conditions list');
        throw error;
      }
    },
  );

  // GET /terms-and-conditions/settings
  // Get T&C settings for the authenticated user's tenant
  fastify.get(
    '/settings',
    {
      schema: {
        description: 'Get Terms & Conditions settings for the authenticated user\'s tenant',
        tags: ['Terms & Conditions'],
        response: {
          200: Type.Union([tenantTncSettingsSchema, Type.Null()]),
          401: errorResponseSchemas[401],
          500: errorResponseSchemas[500],
        },
      },
    },
    async (request, reply) => {
      try {
        const { tenantId } = getAuthenticatedUser(request);

        const settings = await termsAndConditionsService.getTenantSettings(tenantId);

        if (!settings) {
          return reply.code(200).send(null);
        }

        return reply.code(200).send({
          id: settings.id.attributes.value,
          createdAt: settings.createdAt.toISOString(),
          updatedAt: settings.updatedAt.toISOString(),
          attributes: {
            tenantId: settings.tenantId,
            isEnabled: settings.isEnabled,
            lastUpdatedBy: settings.lastUpdatedBy?.attributes.value || null,
            updatedAt: settings.attributes.updatedAt?.toISOString() || null,
          },
        });
      } catch (error) {
        request.log.error(error, 'Error fetching Terms & Conditions settings');
        throw error;
      }
    },
  );
};

export default termsAndConditionsRoutes;
