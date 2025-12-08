import type { FastifyPluginCallbackTypebox } from '@fastify/type-provider-typebox';
import { Type, type Static } from '@sinclair/typebox';
import type { ETLServiceMediator } from '@src/bootstrap';
import { extractCtxFromRequest, tenantResolutionMiddleware } from '@intterra/http';
import { SERVICE_NAME } from '@src/service-name';
import { UUID } from '@intterra/shared-domain/value-objects';
import {
  updateIntegrationProfileRequestSchema,
  updateIntegrationProfileResponseSchema,
} from '../schemas/integration-profile.schema';
import type {
  DatabaseConfig,
  WebServiceConfig,
  ESRIConfig,
  FileLocationConfig,
  ScheduleConfig,
} from '@src/domain/entities/integration-profile.entity';

const paramsSchema = Type.Object({
  id: Type.String({ format: 'uuid' }),
});

type UpdateBody = Static<typeof updateIntegrationProfileRequestSchema>;

/**
 * Discriminated union for data source updates.
 */
type DataSourceUpdate =
  | { dataSourceType: 'database'; dataSourceConfig: DatabaseConfig }
  | { dataSourceType: 'web_service'; dataSourceConfig: WebServiceConfig }
  | { dataSourceType: 'esri_service'; dataSourceConfig: ESRIConfig }
  | { dataSourceType: 'file_location'; dataSourceConfig: FileLocationConfig }
  | { dataSourceType?: undefined; dataSourceConfig?: undefined };

type UpdateMediatorRequest = {
  id: UUID;
  type?: 'cloud_pull';
  tenantId?: UUID;
  isActive?: boolean;
  targetEntityType?: 'incident';
  profileName?: string;
  scheduleType?: 'interval' | 'specific_time' | 'one_time';
  scheduleConfig?: ScheduleConfig;
} & DataSourceUpdate;

/**
 * Build the mediator request from the HTTP body.
 * Handles optional fields and discriminated unions properly.
 */
function buildUpdateRequest(id: UUID, body: UpdateBody): UpdateMediatorRequest {
  const request: UpdateMediatorRequest = { id };

  if (body.type !== undefined) {
    request.type = body.type;
  }
  if (body.tenantId !== undefined) {
    request.tenantId = new UUID(body.tenantId);
  }
  if (body.isActive !== undefined) {
    request.isActive = body.isActive;
  }
  if (body.targetEntityType !== undefined) {
    request.targetEntityType = body.targetEntityType;
  }
  if (body.profileName !== undefined) {
    request.profileName = body.profileName;
  }
  if (body.scheduleType !== undefined && body.scheduleConfig !== undefined) {
    request.scheduleType = body.scheduleType;
    request.scheduleConfig = body.scheduleConfig;
  }

  // Handle data source update - cast is needed because TypeBox schema doesn't have discriminated union
  if (body.dataSourceType !== undefined && body.dataSourceConfig !== undefined) {
    switch (body.dataSourceType) {
      case 'database':
        return { ...request, dataSourceType: 'database', dataSourceConfig: body.dataSourceConfig as DatabaseConfig };
      case 'web_service':
        return {
          ...request,
          dataSourceType: 'web_service',
          dataSourceConfig: body.dataSourceConfig as WebServiceConfig,
        };
      case 'esri_service':
        return { ...request, dataSourceType: 'esri_service', dataSourceConfig: body.dataSourceConfig as ESRIConfig };
      case 'file_location':
        return {
          ...request,
          dataSourceType: 'file_location',
          dataSourceConfig: body.dataSourceConfig as FileLocationConfig,
        };
    }
  }

  return request;
}

export interface UpdateIntegrationProfileRouteOptions {
  mediator: ETLServiceMediator;
}

export const updateIntegrationProfileRoute: FastifyPluginCallbackTypebox<UpdateIntegrationProfileRouteOptions> = (
  fastify,
  opts,
  done,
) => {
  const { mediator } = opts;

  fastify.route<{
    Params: typeof paramsSchema.static;
    Body: typeof updateIntegrationProfileRequestSchema.static;
  }>({
    method: 'PATCH',
    url: '/:id',
    preHandler: [tenantResolutionMiddleware],
    schema: {
      params: paramsSchema,
      body: updateIntegrationProfileRequestSchema,
      response: {
        200: updateIntegrationProfileResponseSchema,
      },
    },
    handler: async (req, reply) => {
      const ctx = extractCtxFromRequest(req, SERVICE_NAME);
      const { id } = req.params;
      const { body } = req;

      // Build typed request with proper handling of optional fields
      const request = buildUpdateRequest(new UUID(id), body);

      const result = await mediator.execute('integration-profile.update', ctx, request);

      return reply.send(result);
    },
  });

  done();
};
