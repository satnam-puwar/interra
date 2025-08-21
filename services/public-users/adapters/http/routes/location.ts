import type { FastifyInstance, FastifyPluginCallback } from 'fastify';
import { Type } from '@sinclair/typebox';
import type { Static } from '@sinclair/typebox';
import {
  errorResponseSchemas,
  createEntitySchema,
  getAuthenticatedPublicUser,
} from '@intterra/http';
import { NotFoundError } from '@intterra/errors';
import { transformLocationToDTO } from '@app/dtos/location';
import { UUID } from '@intterra/shared-domain/value-objects';

// === SCHEMAS ===
export const createLocationSchema = Type.Object({
  name: Type.String(),
  address: Type.Optional(Type.String()),
  latitude: Type.Number(),
  longitude: Type.Optional(Type.Number()),
  radiusMiles: Type.Optional(Type.Number()),
  isPrimary: Type.Optional(Type.Boolean()),
  modules: Type.Array(Type.String()),
});

const locationAttributes = Type.Object({
  userId: Type.String({ format: 'uuid' }),
  name: Type.String(),
  address: Type.String(),
  latitude: Type.Number(),
  longitude: Type.Number(),
  radiusMiles: Type.Number(),
  isPrimary: Type.Boolean(),
});
const locationSchema = createEntitySchema(locationAttributes);
export const locationsSchema = Type.Array(locationSchema);
const locationIdParam = Type.Object({
  id: Type.String({ format: 'uuid' }),
});

const updateLocationSchema = Type.Partial(createLocationSchema);

// === ROUTES ===
const locationRoutes: FastifyPluginCallback = (fastify: FastifyInstance) => {
  const { locationService } = fastify.diContainer;

  // POST /locations — Create location
  fastify.post<{
    Body: Static<typeof createLocationSchema>;
    Reply: Static<typeof locationSchema>;
  }>(
    '/locations',
    {
      schema: {
        body: createLocationSchema,
        response: {
          200: locationSchema,
          400: errorResponseSchemas[400],
          409: errorResponseSchemas[409],
        },
      },
    },
    async (req, reply) => {
      const payload = req.body;
      const authenticatedUser = getAuthenticatedPublicUser(req);
      const location = await locationService.save({
        ...payload,
        userId: new UUID(authenticatedUser.userId), // enforce userId from auth
      });
      return reply.status(200).send(location);
    },
  );

  // GET /locations — Fetch location by user
  fastify.get<{
    Reply: Static<typeof locationSchema>[];
  }>(
    '/locations',
    {
      schema: {
        response: {
          200: Type.Array(locationSchema),  // ✅ expect array of locations
          404: errorResponseSchemas[404],
        },
      },
    },
    async (req) => {
      const userPayload = getAuthenticatedPublicUser(req);
  
      const locations = await locationService.getByUserId(userPayload.userId);
  
      if (locations && locations.length === 0) {
        // ✅ no locations found
        throw new NotFoundError(`Locations of ${userPayload.userId} not found`);
      }
  
      // ✅ return array of DTOs
      return locations ?locations.map(transformLocationToDTO):[];
    },
  );
  // PUT /locations/:id — Update location
  fastify.put<{
    Params: Static<typeof locationIdParam>;
    Body: Static<typeof updateLocationSchema>;
    Reply: Static<typeof locationSchema>;
  }>(
    '/locations/:id',
    {
      schema: {
        params: locationIdParam,
        body: updateLocationSchema,
        response: {
          200: locationSchema,
          400: errorResponseSchemas[400],
          404: errorResponseSchemas[404],
        },
      },
    },
    async (req) => {
      const updated = await locationService.updateLocation(
        req.params.id,
        req.body,
      );
      return transformLocationToDTO(updated);
    },
  );

  // DELETE /locations/:id — Remove location
  fastify.delete<{
    Params: Static<typeof locationIdParam>;
    Reply: { success: boolean };
  }>(
    '/locations/:id',
    {
      schema: {
        params: locationIdParam,
        response: {
          200: Type.Object({ success: Type.Boolean() }),
          404: errorResponseSchemas[404],
        },
      },
    },
    async (req, reply) => {
      const deleted = await locationService.deleteLocation(req.params.id);
      if (deleted === null)
        throw new NotFoundError(
          `Location with ID ${req.params.id} not found`,
        );
      return reply.status(200).send({ success: true });
    },
  );
};

export default locationRoutes;
