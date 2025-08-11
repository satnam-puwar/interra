import type { FastifyInstance, FastifyPluginCallback } from 'fastify';
import { Type } from '@sinclair/typebox';
import type { Static } from '@sinclair/typebox';
import { UUID } from '@intterra/shared-domain/value-objects';
import { getAuthenticatedUser, errorResponseSchemas, createEntitySchema } from '@intterra/http';
import { transformLocationToDTO } from '@app/dtos/location';


// === SCHEMAS ===
export const createLocationSchema = Type.Object({
  name: Type.String(),
  address: Type.String(),
  latitude: Type.Number(),
  longitude: Type.Number(),
  radiusMiles: Type.Number()
});

const locationAttributes = Type.Object({
  name: Type.String(),
  address: Type.String(),
  latitude: Type.Number(),
  longitude: Type.Number(),
  radiusMiles: Type.Number()
});
const locationSchema = createEntitySchema(locationAttributes);

// === ROUTES ===
const locationRoutes: FastifyPluginCallback = (fastify: FastifyInstance) => {
  const { locationService } = fastify.diContainer;

  fastify.post<{
    Body: Static<typeof createLocationSchema>;
    Reply: Static<typeof locationSchema>;
  }>('/', {
    schema: {
      body: createLocationSchema,
      response: {
        200: locationSchema,
        400: errorResponseSchemas[400],
        409: errorResponseSchemas[409]
      },
    },
  }, async (req, reply) => {
    const payload = req.body;

    const locationPayload = getAuthenticatedUser(req);

    const location = await locationService.save({
      ...payload
    });

    return reply.status(200).send(transformLocationToDTO(location));
  });
};


export default locationRoutes;