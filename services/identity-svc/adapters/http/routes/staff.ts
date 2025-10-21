import type { FastifyInstance, FastifyPluginCallback, FastifyRequest } from 'fastify';
import { Type } from '@sinclair/typebox';
import type { Static } from '@sinclair/typebox';
import {
  getAuthenticatedUser,
  errorResponseSchemas,
  createEntitySchema,
  tenantResolutionMiddleware,
  tenantHeaderSchema,
  describeResource,
} from '@intterra/http';
import { transformStaffToDTO, transformTenantStaffToDTO } from '@app/dtos';
import { UUID } from '@intterra/shared-domain/value-objects';
import type { Principal, Resource } from '@intterra/authz';
import { SERVICE_NAME } from 'service-name';
import type { CreateTenantStaffPayload } from '@domain/interfaces/staff-service';

//=== SCHEMAS ===
export const createStaffSchema = Type.Object({
  email: Type.String({ format: 'email' }),
  roleIds: Type.Optional(Type.Array(Type.String({ format: 'uuid' }))),
  tenantIds: Type.Optional(
    Type.Union([Type.Array(Type.String({ format: 'uuid' })), Type.Literal('ALL')]),
  ),
});

const roleSchema = Type.Object({
  id: Type.String({ format: 'uuid' }),
  name: Type.String(),
  description: Type.Union([Type.String(), Type.Null()]),
});

const tenantSchema = Type.Object({
  id: Type.String({ format: 'uuid' }),
  name: Type.String(),
  email: Type.Union([Type.String(), Type.Null()]),
});

const userAttributes = Type.Object({
  authId: Type.String({ format: 'uuid' }),
  firstName: Type.String(),
  middleName: Type.Union([Type.String(), Type.Null()]),
  lastName: Type.String(),
  email: Type.String({ format: 'email' }),
  username: Type.String(),
  phoneNumber: Type.Optional(Type.String()),
  isActive: Type.Boolean(),
  tenantId: Type.String({ format: 'uuid' }),
});

const baseUserSchema = createEntitySchema(userAttributes);
const userSchema = Type.Object({
  ...baseUserSchema.properties,
  roles: Type.Array(roleSchema),
  tenants: Type.Array(tenantSchema),
});

export const assignTenantSchema = Type.Object({
  selectAll: Type.Boolean(),
  tenantIds: Type.Array(Type.String({ format: 'uuid' })),
});

export const assignTenantParamsSchema = Type.Object({
  userId: Type.String({ format: 'uuid' }),
});

const staffTenantAttributes = Type.Object({
  userId: Type.String({ format: 'uuid' }),
  tenantId: Type.String({ format: 'uuid' }),
  isActive: Type.Boolean(),
});

const baseStaffTenantSchema = createEntitySchema(staffTenantAttributes);

export const staffTenantSchema = Type.Object({
  ...baseStaffTenantSchema.properties,
});

//*****************************Routes start from here************ */
const staffRoutes: FastifyPluginCallback = (fastify: FastifyInstance) => {
  // const { entraUserService, staffService } = fastify.diContainer;
  const { staffService } = fastify.diContainer;

  // create user route
  fastify.post<{
    Body: Static<typeof createStaffSchema>;
    Reply: Static<typeof userSchema>;
  }>(
    '/',
    {
      preHandler: [tenantResolutionMiddleware],
      schema: {
        description: 'Add a new staff user',
        tags: ['staff'],
        headers: tenantHeaderSchema,
        body: createStaffSchema,
        response: {
          201: userSchema,
          400: errorResponseSchemas[400],
          404: errorResponseSchemas[404],
          409: errorResponseSchemas[409],
        },
      },
      config: {
        auth: {
          requires: [
            {
              action: 'create-staff:create',
              resource: (req: FastifyRequest): Resource =>
                describeResource(req, 'create-staff:create', SERVICE_NAME),
            },
          ],
        },
      },
    },
    async (req, reply) => {
      const payload = req.body;

      const userPayload = getAuthenticatedUser(req);
      const { principal, resolvedTenantId } = req;
      const user = await staffService.createStaff(
        {
          tenantId: resolvedTenantId,
          email: payload.email,
          createdBy: new UUID(userPayload.userId.attributes.value),
          updatedBy: new UUID(userPayload.userId.attributes.value),
          ...(payload.roleIds !== undefined
            ? { roleIds: payload.roleIds.map(id => new UUID(id)) }
            : {}),
          ...(payload.tenantIds === 'ALL'
            ? { tenantIds: 'ALL' as const }
            : payload.tenantIds !== undefined
              ? { tenantIds: payload.tenantIds.map(id => new UUID(id)) }
              : {}),
        },
        principal as Principal,
      );

      return reply.status(201).send(transformStaffToDTO(user));
    },
  );

  // assign tenants to staff
  fastify.put<{
    Params: Static<typeof assignTenantParamsSchema>;
    Body: Static<typeof assignTenantSchema>;
    Reply: Static<typeof staffTenantSchema>[];
  }>(
    '/:userId/tenant',
    {
      schema: {
        summary: 'Replace staff tenant assignments',
        description:
          "Replaces the staff user's tenant assignments to exactly match the requested set. If selectAll is true, the user is assigned to all tenants except their default tenant. If selectAll is false or omitted, tenantIds must be a non-empty array and the final assignments will exactly match that set (the default tenant is always excluded). The operation is idempotent and uses a replace semantics (delete those not in the set, then upsert the rest).",
        tags: ['Staff'],
        security: [{ bearerAuth: [] }],
        params: assignTenantParamsSchema,
        body: assignTenantSchema,
        response: {
          200: Type.Array(staffTenantSchema),
          400: errorResponseSchemas[400],
          401: errorResponseSchemas[401],
          403: errorResponseSchemas[403],
          404: errorResponseSchemas[404],
        },
      },
      config: {
        auth: {
          requires: [
            {
              action: 'tenant-staff:update',
              resource: (req: FastifyRequest): Resource =>
                describeResource(req, 'user', SERVICE_NAME),
            },
          ],
        },
      },
    },
    async (req, reply) => {
      const {
        principal,
        params: { userId },
        body,
      } = req;

      const payload = {
        userId: new UUID(userId),
        tenantIds: body.tenantIds.map(id => new UUID(id)),
        selectAll: body.selectAll,
      };
      const result = await staffService.assignTenantsToStaff(
        payload as CreateTenantStaffPayload,
        principal,
      );
      return reply.status(200).send(result.map(transformTenantStaffToDTO));
    },
  );
};

export default staffRoutes;
