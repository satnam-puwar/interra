import type { FastifyInstance } from 'fastify';
import { Type } from '@sinclair/typebox';
import { getAuthenticatedUser } from '@intterra/http/middleware/authn/fastify-authn';

// Simple Terms & Conditions response schema
const termsAndConditionsResponseSchema = Type.Object({
  id: Type.String(),
  tenantId: Type.String(),
  version: Type.String(),
  locale: Type.String(),
  title: Type.String(),
  bodyHtml: Type.String(),
  effectiveAt: Type.String({ format: 'date-time' }),
  isActive: Type.Boolean(),
  createdAt: Type.String({ format: 'date-time' }),
  updatedAt: Type.String({ format: 'date-time' }),
});

// Query schema for locale parameter
const getTermsQuerySchema = Type.Object({
  locale: Type.Optional(Type.String({ default: 'en' })),
});

async function termsAndConditionsRoutes(fastify: FastifyInstance) {
  // GET /terms-and-conditions - Get the latest Terms & Conditions for authenticated user's tenant
  fastify.get(
    '/',
    {
      schema: {
        description: 'Get the latest Terms & Conditions for the authenticated user\'s tenant',
        tags: ['Terms & Conditions'],
        querystring: getTermsQuerySchema,
        response: {
          200: Type.Union([termsAndConditionsResponseSchema, Type.Null()]),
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
        },
      },
    },
    async (request, reply) => {
      try {
        const { tenantId } = getAuthenticatedUser(request);
        const { locale = 'en' } = request.query as { locale?: string };

        // Get the latest terms for the user's tenant
        const terms = await request.diContainer.termsAndConditionsService.getLatestTerms(
          tenantId,
          locale,
        );

        if (!terms) {
          return reply.status(404).send({
            statusCode: 404,
            error: 'Not Found',
            message: 'No Terms & Conditions found for this tenant',
          });
        }

        // Return simplified response format
        return reply.status(200).send({
          id: terms.id.attributes.value,
          tenantId: terms.attributes.tenantId,
          version: terms.attributes.version,
          locale: terms.attributes.locale,
          title: terms.attributes.title,
          bodyHtml: terms.attributes.bodyHtml,
          effectiveAt: terms.attributes.effectiveAt.toISOString(),
          isActive: terms.attributes.isActive,
          createdAt: terms.createdAt.toISOString(),
          updatedAt: terms.updatedAt.toISOString(),
        });
      } catch (error) {
        request.log.error(error, 'Error fetching Terms & Conditions');
        return reply.status(500).send({
          statusCode: 500,
          error: 'Internal Server Error',
          message: 'Failed to fetch Terms & Conditions',
        });
      }
    },
  );
}

export default termsAndConditionsRoutes;
