import type { FastifyInstance } from 'fastify';
import { Type } from '@sinclair/typebox';
import { getAuthenticatedUser } from '@intterra/http/middleware/authn/fastify-authn';
import { transformTermsToDTO } from '@app/dtos/terms-and-conditions';
import { UUID } from '@intterra/shared-domain/value-objects';
import type { UpsertTermsPayload } from '@domain/interfaces/terms-and-conditions-service';
import { NotFoundError, ForbiddenError } from '@intterra/errors';

// Terms & Conditions response schema (aligned with other DTOs: attributes grouping)
const termsAndConditionsResponseSchema = Type.Object({
  id: Type.String(),
  createdAt: Type.String({ format: 'date-time' }),
  updatedAt: Type.String({ format: 'date-time' }),
  createdBy: Type.String({ format: 'uuid' }),
  updatedBy: Type.String({ format: 'uuid' }),
  attributes: Type.Object({
    tenantId: Type.String({ format: 'uuid' }),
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

// Params schema for tenantId
const tenantParamsSchema = Type.Object({
  tenantId: Type.String({ format: 'uuid' }),
});

// Params schema for tenantId and id
const tenantAndIdParamsSchema = Type.Object({
  tenantId: Type.String({ format: 'uuid' }),
  id: Type.String({ format: 'uuid' }),
});

function termsAndConditionsRoutes(fastify: FastifyInstance): void {
  const upsertBodySchema = Type.Object({
    id: Type.Optional(Type.String({ format: 'uuid' })),
    tenantId: Type.Optional(Type.String({ format: 'uuid' })),
    version: Type.String(),
    locale: Type.String(),
    title: Type.String(),
    bodyHtml: Type.String(),
    effectiveAt: Type.String({ format: 'date-time' }),
    isActive: Type.Optional(Type.Boolean()),
  });

  interface UpsertTermsBody {
    id?: string;
    version: string;
    locale: string;
    title: string;
    bodyHtml: string;
    effectiveAt: string;
    isActive?: boolean;
  }

  fastify.put<{ Params: { tenantId: string }; Body: UpsertTermsBody }>(
    '/',
    {
      schema: {
        summary: 'Upsert Terms & Conditions',
        description: 'Create or update (upsert) a Terms & Conditions record',
        tags: ['Terms & Conditions'],
        security: [{ bearerAuth: [] }],
        params: tenantParamsSchema,
        body: upsertBodySchema,
        response: {
          200: termsAndConditionsResponseSchema,
          201: termsAndConditionsResponseSchema,
          403: Type.Object({
            statusCode: Type.Number(),
            error: Type.String(),
            message: Type.String(),
          }),
        },
      },
    },
    async (request, reply) => {
      const authUser = getAuthenticatedUser(request);
      const { body, params } = request;

      // Validate that user has access to this tenant
      if (authUser.tenantId.attributes.value !== params.tenantId) {
        return reply.status(403).send({
          statusCode: 403,
          error: 'Forbidden',
          message: 'Access denied to this tenant',
        });
      }

      const payload: UpsertTermsPayload = {
        version: body.version,
        locale: body.locale,
        title: body.title,
        bodyHtml: body.bodyHtml,
        effectiveAt: new Date(body.effectiveAt),
        tenantId: new UUID(params.tenantId), // Use tenantId from URL parameter
        actorId: new UUID(authUser.userId.attributes.value),
        ...(body.isActive !== undefined && { isActive: body.isActive }),
        ...(body.id !== undefined &&
          body.id !== null &&
          body.id !== '' && { id: new UUID(body.id) }),
      };

      const result = await request.diContainer.termsAndConditionsService.upsertTerms(payload);

      return reply
        .status(body.id !== undefined && body.id !== null ? 200 : 201)
        .send(transformTermsToDTO(result));
    },
  );
  interface GetTermsQuery {
    locale?: string;
  }

  // GET /tenants/:tenantId/terms-and-conditions - Get the latest Terms & Conditions for specified tenant
  fastify.get<{ Params: { tenantId: string }; Querystring: GetTermsQuery }>(
    '/',
    {
      schema: {
        summary: 'Get latest Terms & Conditions',
        description: 'Get the latest Terms & Conditions for the specified tenant',
        tags: ['Terms & Conditions'],
        security: [{ bearerAuth: [] }],
        params: tenantParamsSchema,
        querystring: getTermsQuerySchema,
        response: {
          200: Type.Union([termsAndConditionsResponseSchema, Type.Null()]),
          403: Type.Object({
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
        },
      },
    },
    async (request, reply) => {
      const authUser = getAuthenticatedUser(request);
      const { params } = request;
      const { locale = 'en' } = request.query;

      // Validate that user has access to this tenant
      if (authUser.tenantId.attributes.value !== params.tenantId) {
        return reply.status(403).send({
          statusCode: 403,
          error: 'Forbidden',
          message: 'Access denied to this tenant',
        });
      }

      // Get the latest terms for the specified tenant
      const terms = await request.diContainer.termsAndConditionsService.getLatestTerms(
        new UUID(params.tenantId),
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
    },
  );

  // PATCH /terms-and-conditions/:id/enable - Enable specific terms
  fastify.patch<{ Params: { tenantId: string; id: string } }>(
    '/:id/enable',
    {
      schema: {
        summary: 'Enable Terms & Conditions',
        description: 'Enable specific Terms & Conditions by ID',
        tags: ['Terms & Conditions'],
        security: [{ bearerAuth: [] }],
        params: tenantAndIdParamsSchema,
        response: {
          200: termsAndConditionsResponseSchema,
          403: Type.Object({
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
        },
      },
    },
    async (request, reply) => {
      try {
        const authUser = getAuthenticatedUser(request);
        const { id, tenantId } = request.params;

        // Validate that user has access to this tenant
        if (authUser.tenantId.attributes.value !== tenantId) {
          return reply.status(403).send({
            statusCode: 403,
            error: 'Forbidden',
            message: 'Access denied to this tenant',
          });
        }

        const terms = await request.diContainer.termsAndConditionsService.enableTerms(
          id,
          tenantId,
          authUser.userId.attributes.value,
        );

        return reply.status(200).send(transformTermsToDTO(terms));
      } catch (error) {
        request.log.error(error);

        // Handle known domain errors
        if (error instanceof NotFoundError) {
          return reply.status(404).send({
            statusCode: 404,
            error: 'Not Found',
            message: error.message,
          });
        }

        if (error instanceof ForbiddenError) {
          return reply.status(403).send({
            statusCode: 403,
            error: 'Forbidden',
            message: 'Access denied to this resource',
          });
        }

        // Handle generic/unexpected errors with user-friendly message
        return reply.status(500).send({
          statusCode: 500,
          error: 'Internal Server Error',
          message: 'Failed to enable Terms & Conditions',
        });
      }
    },
  );

  // PATCH /terms-and-conditions/:id/disable - Disable specific terms
  fastify.patch<{ Params: { tenantId: string; id: string } }>(
    '/:id/disable',
    {
      schema: {
        summary: 'Disable Terms & Conditions',
        description: 'Disable specific Terms & Conditions by ID',
        tags: ['Terms & Conditions'],
        security: [{ bearerAuth: [] }],
        params: tenantAndIdParamsSchema,
        response: {
          200: termsAndConditionsResponseSchema,
          403: Type.Object({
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
        },
      },
    },
    async (request, reply) => {
      try {
        const authUser = getAuthenticatedUser(request);
        const { id, tenantId } = request.params;

        // Validate that user has access to this tenant
        if (authUser.tenantId.attributes.value !== tenantId) {
          return reply.status(403).send({
            statusCode: 403,
            error: 'Forbidden',
            message: 'Access denied to this tenant',
          });
        }

        const terms = await request.diContainer.termsAndConditionsService.disableTerms(
          id,
          tenantId,
          authUser.userId.attributes.value,
        );

        return reply.status(200).send(transformTermsToDTO(terms));
      } catch (error) {
        request.log.error(error);

        // Handle known domain errors
        if (error instanceof NotFoundError) {
          return reply.status(404).send({
            statusCode: 404,
            error: 'Not Found',
            message: error.message,
          });
        }

        if (error instanceof ForbiddenError) {
          return reply.status(403).send({
            statusCode: 403,
            error: 'Forbidden',
            message: 'Access denied to this resource',
          });
        }

        // Handle generic/unexpected errors with user-friendly message
        return reply.status(500).send({
          statusCode: 500,
          error: 'Internal Server Error',
          message: 'Failed to disable Terms & Conditions',
        });
      }
    },
  );
}

export default termsAndConditionsRoutes;
