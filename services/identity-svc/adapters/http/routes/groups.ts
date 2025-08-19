import { transformGroupToDTO, type CreateGroupRequestDTO } from "@app/dtos";
import { NotFoundError, UnauthorizedError } from "@intterra/errors";
import {
  authzConfig,
  createEntitySchema,
  errorResponseSchemas,
  getAuthenticatedUser
} from "@intterra/http";
import { Type } from "@sinclair/typebox";
import type { FastifyInstance, FastifyPluginCallback } from "fastify";

const groupAttributes = Type.Object({
  name: Type.String(),
  description: Type.Union([Type.String(), Type.Null()]),
  tenantId: Type.String({ format: "uuid" }),
  isActive: Type.Optional(Type.Boolean()),
});

const groupSchema = createEntitySchema(groupAttributes);

const createGroupSchema = Type.Object({
  name: Type.String(),
  description: Type.Optional(Type.Union([Type.String(), Type.Null()])),
});

const groupRoutes: FastifyPluginCallback = (fastify: FastifyInstance) => {
  const { groupService } = fastify.diContainer;

  // === Create Group ===
  fastify.post<{
    Body: CreateGroupRequestDTO;
  }>(
    "/",
    {
      schema: {
        body: createGroupSchema,
        response: {
          200: groupSchema,
          400: errorResponseSchemas[400],
          401: errorResponseSchemas[401],
          403: errorResponseSchemas[403],
          409: errorResponseSchemas[409],
        },
      },
      config: {
        authz: {
          ...authzConfig,
          requires: {
            action: "group:create",
            resource: (req) => ({
              ...authzConfig.resourceBase(req),
              kind: "group",
            }),
          },
        },
      }
    },
    async (request, reply) => {
      const { sub } = request;
      if (!sub) {
        // If subject is missing, treat as unauthorized
        throw new UnauthorizedError("Missing subject for authorization.");
      }

      const tenantId = request.routeOptions.config.authz?.getTenantId?.(request) ?? sub.dom;
      const result = await groupService.createGroup(
        {
          ...request.body,
          tenantId,
          isActive: true,
        },
        sub
      );

      return reply.code(200).send(transformGroupToDTO(result));
    }
  );

  // delete group
  fastify.delete<{ Params: { id: string } }>(
    "/:id",
    {
      schema: {
        params: Type.Object({
          id: Type.String({ format: "uuid" }),
        }),
        response: {
          200: groupSchema,
          400: errorResponseSchemas[400],
          404: errorResponseSchemas[404],
          409: errorResponseSchemas[409],
        },
      },
      config: {
        authz: {
          ...authzConfig,
          requires: {
            action: "group:delete",
            resource: (req) => ({
              ...authzConfig.resourceBase(req),
              kind: "group",
            }),
          },
        },
      }
    },
    async (request, reply) => {
      const userPayload = getAuthenticatedUser(request);

      const result = await groupService.deleteGroup(
        request.params.id,
        userPayload.userId
      );

      return reply.code(200).send(transformGroupToDTO(result));
    }
  );

  // get all groups by within tenant
  fastify.get(
    "/",
    {
      schema: {
        response: {
          200: Type.Array(groupSchema),
          400: errorResponseSchemas[400],
          401: errorResponseSchemas[401],
          403: errorResponseSchemas[403],
          409: errorResponseSchemas[409],
        },
      },
      config: {
        authz: {
          ...authzConfig,
          requires: {
            action: "group:read",
            resource: (req) => ({
              ...authzConfig.resourceBase(req),
              kind: "group",
            }),
          },
        },
      }
    },
    async (request, reply) => {
      const userPayload = getAuthenticatedUser(request);
      const result = await groupService.getGroupsByTenantId(
        userPayload.tenantId
      );
      return reply.code(200).send(result.map(transformGroupToDTO));
    }
  );

  // get group by id
  fastify.get<{ Params: { id: string } }>(
    "/:id",
    {
      schema: {
        params: Type.Object({
          id: Type.String({ format: "uuid" }),
        }),
        response: {
          200: groupSchema,
          400: errorResponseSchemas[400],
          404: errorResponseSchemas[404],
          409: errorResponseSchemas[409],
        },
      },
      config: {
        authz: {
          ...authzConfig,
          requires: {
            action: "group:create",
            resource: (req) => {
              const { id } = (req as { params: { id: string } }).params;
              return {
                ...authzConfig.resourceBase(req),
                kind: "group",
                id,
              };
            },
          },
        },
      }
    },
    async (request, reply) => {
      const result = await groupService.getGroupById(request.params.id);

      if (!result) {
        throw new NotFoundError(`Group with id ${request.params.id} not found`);
      }

      return reply.code(200).send(transformGroupToDTO(result));
    }
  );
};

export default groupRoutes;
