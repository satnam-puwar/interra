import type { FastifyPluginCallbackTypebox } from '@fastify/type-provider-typebox';
import type { ETLServiceMediator } from '@src/bootstrap';
import { extractCtxFromRequest, tenantResolutionMiddleware } from '@intterra/http';
import { SERVICE_NAME } from '@src/service-name';
import { UUID } from '@intterra/shared-domain/value-objects';
import {
  createIntegrationProfileRequestSchema,
  createIntegrationProfileResponseSchema,
  type CreateIntegrationProfileRequest,
} from '../schemas/integration-profile.schema';
import type {
  DatabaseConfig,
  WebServiceConfig,
  ESRIConfig,
  FileLocationConfig,
  ScheduleConfig,
} from '@src/domain/entities/integration-profile.entity';

/**
 * Discriminated union for data source configuration.
 */
type DataSourceRequest =
  | { dataSourceType: 'database'; dataSourceConfig: DatabaseConfig }
  | { dataSourceType: 'web_service'; dataSourceConfig: WebServiceConfig }
  | { dataSourceType: 'esri_service'; dataSourceConfig: ESRIConfig }
  | { dataSourceType: 'file_location'; dataSourceConfig: FileLocationConfig };

/**
 * Discriminated union for schedule configuration.
 */
type ScheduleRequest =
  | { scheduleType: 'interval'; scheduleConfig: ScheduleConfig }
  | { scheduleType: 'specific_time'; scheduleConfig: ScheduleConfig }
  | { scheduleType: 'one_time'; scheduleConfig: ScheduleConfig }
  | { scheduleType?: undefined; scheduleConfig?: undefined };

/**
 * Full request type matching the use-case Request.
 */
type MediatorRequest = {
  type: 'cloud_pull';
  tenantId: UUID;
  isActive?: boolean;
  targetEntityType?: 'incident';
  profileName?: string;
} & DataSourceRequest &
  ScheduleRequest;

/**
 * Build base fields (without discriminated unions).
 */
function buildBaseFields(
  body: CreateIntegrationProfileRequest,
  tenantId: UUID,
): { type: 'cloud_pull'; tenantId: UUID; isActive?: boolean; targetEntityType?: 'incident'; profileName?: string } {
  const base: {
    type: 'cloud_pull';
    tenantId: UUID;
    isActive?: boolean;
    targetEntityType?: 'incident';
    profileName?: string;
  } = {
    type: body.type,
    tenantId,
  };

  if (body.isActive !== undefined) {
    base.isActive = body.isActive;
  }
  if (body.targetEntityType !== undefined) {
    base.targetEntityType = body.targetEntityType;
  }
  if (body.profileName !== undefined) {
    base.profileName = body.profileName;
  }

  return base;
}

/**
 * Build schedule portion of request.
 */
function buildScheduleFields(body: CreateIntegrationProfileRequest): ScheduleRequest {
  if (body.scheduleType === 'interval') {
    return { scheduleType: 'interval', scheduleConfig: body.scheduleConfig };
  }
  if (body.scheduleType === 'specific_time') {
    return { scheduleType: 'specific_time', scheduleConfig: body.scheduleConfig };
  }
  if (body.scheduleType === 'one_time') {
    return { scheduleType: 'one_time', scheduleConfig: body.scheduleConfig };
  }
  return {};
}

/**
 * Build the full mediator request using discriminated unions.
 */
function buildMediatorRequest(body: CreateIntegrationProfileRequest, tenantId: UUID): MediatorRequest {
  const base = buildBaseFields(body, tenantId);
  const schedule = buildScheduleFields(body);

  // Use switch to return proper discriminated union
  switch (body.dataSourceType) {
    case 'database':
      return {
        ...base,
        ...schedule,
        dataSourceType: 'database',
        dataSourceConfig: body.dataSourceConfig,
      };
    case 'web_service':
      return {
        ...base,
        ...schedule,
        dataSourceType: 'web_service',
        dataSourceConfig: body.dataSourceConfig,
      };
    case 'esri_service':
      return {
        ...base,
        ...schedule,
        dataSourceType: 'esri_service',
        dataSourceConfig: body.dataSourceConfig,
      };
    case 'file_location':
      return {
        ...base,
        ...schedule,
        dataSourceType: 'file_location',
        dataSourceConfig: body.dataSourceConfig,
      };
  }
}

export interface CreateIntegrationProfileRouteOptions {
  mediator: ETLServiceMediator;
}

export const createIntegrationProfileRoute: FastifyPluginCallbackTypebox<CreateIntegrationProfileRouteOptions> = (
  fastify,
  opts,
  done,
) => {
  const { mediator } = opts;

  fastify.route<{
    Body: CreateIntegrationProfileRequest;
  }>({
    method: 'POST',
    url: '/',
    preHandler: [tenantResolutionMiddleware],
    schema: {
      body: createIntegrationProfileRequestSchema,
      response: {
        201: createIntegrationProfileResponseSchema,
      },
    },
    handler: async (req, reply) => {
      const ctx = extractCtxFromRequest(req, SERVICE_NAME);
      const { body } = req;

      // Resolve tenant ID from body or context
      const tenantId =
        typeof body.tenantId === 'string' && body.tenantId.length > 0 ? new UUID(body.tenantId) : ctx.resolvedTenantId;

      // Build typed request with proper handling of optional fields
      const request = buildMediatorRequest(body, tenantId);

      const result = await mediator.execute('integration-profile.create', ctx, request);

      return reply.code(201).send(result);
    },
  });

  done();
};
