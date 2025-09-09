import type { FastifyInstance } from 'fastify';
import { Type } from '@sinclair/typebox';
import { getAuthenticatedUser } from '@intterra/http/middleware/authn/fastify-authn';
import { transformTermsToDTO } from '@app/dtos/terms-and-conditions';
import { Type as T } from '@sinclair/typebox';

// Terms & Conditions response schema (aligned with other DTOs: attributes grouping)
const termsAndConditionsResponseSchema = Type.Object({
  id: Type.String(),
  createdAt: Type.String({ format: 'date-time' }),
  updatedAt: Type.String({ format: 'date-time' }),
  createdBy: Type.String(),
  updatedBy: Type.String(),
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

// Query schema for locale parameter
const getTermsQuerySchema = Type.Object({
  locale: Type.Optional(Type.String({ default: 'en' })),
});

function termsAndConditionsRoutes(fastify: FastifyInstance): void {
  const upsertBodySchema = T.Object({
    id: T.Optional(T.String({ format: 'uuid' })),
    tenantId: T.String(),
    version: T.String(),
    locale: T.String(),
    title: T.String(),
    bodyHtml: T.String(),
    effectiveAt: T.String({ format: 'date-time' }),
    isActive: T.Optional(T.Boolean()),
  });

  interface UpsertTermsBody {
    id?: string;
    tenantId: string;
    version: string;
    locale: string;
    title: string;
    bodyHtml: string;
    effectiveAt: string;
    isActive?: boolean;
  }

  fastify.post<{ Body: UpsertTermsBody }>(
    '/',
    {
      schema: {
        description: 'Create or update (upsert) a Terms & Conditions record',
        tags: ['Terms & Conditions'],
        body: upsertBodySchema,
        response: {
          200: termsAndConditionsResponseSchema,
          201: termsAndConditionsResponseSchema,
        },
      },
    },
    async (request, reply) => {
      const authUser = getAuthenticatedUser(request);
      const { body } = request;
      const result = await request.diContainer.termsAndConditionsService.upsertTerms({
        ...body,
        actorId: authUser.userId.attributes.value,
      });

      return reply.status(body.id != null ? 200 : 201).send(transformTermsToDTO(result));
    },
  );
  interface GetTermsQuery {
    locale?: string;
  }

  // GET /terms-and-conditions - Get the latest Terms & Conditions for authenticated user's tenant
  fastify.get<{ Querystring: GetTermsQuery }>(
    '/',
    {
      schema: {
        description: "Get the latest Terms & Conditions for the authenticated user's tenant",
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
        const { locale = 'en' } = request.query;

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

        // Return standardized DTO
        return reply.status(200).send(transformTermsToDTO(terms));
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
