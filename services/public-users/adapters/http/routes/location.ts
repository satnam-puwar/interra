import { transformLocationToDTO } from '@app/dtos/location';
import { createEntitySchema, errorResponseSchemas } from '@intterra/http';
import { UUID } from '@intterra/shared-domain/value-objects';
import type { Static } from '@sinclair/typebox';
import { Type } from '@sinclair/typebox';
import type { FastifyInstance, FastifyPluginCallback } from 'fastify';

// === SCHEMAS ===
export const createLocationSchema = Type.Object({
  name: Type.String(),
  address: Type.String(),
  latitude: Type.Number(),
  longitude: Type.Number(),
  radiusMiles: Type.Number(),
  isPrimary: Type.Boolean(),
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
const locationRoutes: FastifyPluginCallback = (fastify: FastifyInstance, _opts, done) => {
  const { locationService } = fastify.diContainer;

  // POST /locations — Create location
  fastify.post<{
    Body: Static<typeof createLocationSchema>;
    Reply: Static<typeof locationSchema>;
  }>(
    '/locations',
    {
      schema: {
        description:
          'Create a new location for the authenticated user with address, coordinates, and radius information',
        summary: 'Create location',
        tags: ['Locations'],
        body: createLocationSchema,
        response: {
          201: locationSchema,
          401: errorResponseSchemas[401],
          403: errorResponseSchemas[403],
        },
      },
    },
    async (req, reply) => {
      const payload = req.body;
      const { principal } = req;
      const { userId } = principal;

      const location = await locationService.createLocation({
        ...payload,
        userId: userId,
      });
      return reply.status(201).send(transformLocationToDTO(location));
    },
  );

  // GET /locations — Fetch location by user
  fastify.get<{
    Reply: Static<typeof locationSchema>[];
  }>(
    '/locations',
    {
      schema: {
        description: 'Retrieve all locations associated with the authenticated user',
        summary: 'Get user locations',
        tags: ['Locations'],
        response: {
          200: Type.Array(locationSchema),
          401: errorResponseSchemas[401],
          403: errorResponseSchemas[403],
          404: errorResponseSchemas[404],
        },
      },
    },
    async req => {
      const { principal } = req;
      const { userId } = principal;
      const locations = await locationService.getLocationsByUserId(userId);

      // ✅ return array of DTOs
      const list = locations ?? [];
      return list.map(transformLocationToDTO);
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
        description: 'Update an existing location by ID. Only provided fields will be updated.',
        summary: 'Update location',
        tags: ['Locations'],
        params: locationIdParam,
        body: updateLocationSchema,
        response: {
          401: errorResponseSchemas[401],
          403: errorResponseSchemas[403],
        },
      },
    },
    async req => {
      const updated = await locationService.updateLocation(new UUID(req.params.id), req.body);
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
        description: 'Delete a specific location by ID. Returns success confirmation.',
        summary: 'Delete location',
        tags: ['Locations'],
        params: locationIdParam,
        response: {
          200: Type.Object({ success: Type.Boolean() }),
          401: errorResponseSchemas[401],
          403: errorResponseSchemas[403],
          404: errorResponseSchemas[404],
        },
      },
    },
    async (req, reply) => {
      await locationService.deleteLocation(new UUID(req.params.id));
      return reply.status(200).send({ success: true });
    },
  );
  done();
};

export default locationRoutes;
