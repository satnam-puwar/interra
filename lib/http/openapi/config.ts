import type { OpenAPIV3 } from 'openapi-types';

export interface EnvironmentVariables {
  /** Enable or disable Swagger UI (default: true) */
  OPEN_API_UI_SWAGGER_ENABLED?: string;
  /** Custom route prefix for Swagger UI (default: /docs) */
  OPEN_API_UI_SWAGGER_ROUTE_PREFIX?: string;
  /** Base path for API requests in Swagger UI (e.g., /attachments for sub-path deployments, default: undefined) */
  OPEN_API_UI_SWAGGER_INDEX_PREFIX?: string;
  /** Enable or disable Scalar reference UI (default: true) */
  OPEN_API_UI_SCALAR_ENABLED?: string;
  /** Custom route prefix for Scalar reference UI (default: /api-reference) */
  OPEN_API_UI_SCALAR_ROUTE_PREFIX?: string;
  /** OpenAPI info title (default: API) */
  OPEN_API_INFO_TITLE: string;
  /** OpenAPI info version (default: 1.0.0) */
  OPEN_API_INFO_VERSION: string;
  /** OpenAPI info description (default: undefined) */
  OPEN_API_INFO_DESCRIPTION?: string;
  /** OpenAPI terms of service URL (default: undefined) */
  OPEN_API_INFO_TERMS_OF_SERVICE?: string;
  /** OpenAPI contact name (default: undefined) */
  OPEN_API_INFO_CONTACT_NAME?: string;
  /** OpenAPI contact URL (default: undefined) */
  OPEN_API_INFO_CONTACT_URL?: string;
  /** OpenAPI contact email (default: undefined) */
  OPEN_API_INFO_CONTACT_EMAIL?: string;
  /** OpenAPI license name (default: undefined) */
  OPEN_API_INFO_LICENSE_NAME?: string;
  /** OpenAPI license URL (default: undefined) */
  OPEN_API_INFO_LICENSE_URL?: string;
  /** OpenAPI server URL (default: undefined) */
  OPEN_API_SERVER_URL?: string;
  /** OpenAPI server description (default: undefined) */
  OPEN_API_SERVER_DESCRIPTION?: string;
}

export interface IntterraOpenAPIOptions {
  ui?: {
    swaggerUI?: {
      enabled?: boolean;
      routePrefix?: `/${string}`;
      indexPrefix?: `/${string}`;
    };
    scalar?: {
      enabled?: boolean;
      routePrefix?: `/${string}`;
    };
  };
  info: OpenAPIV3.InfoObject;
  servers?: OpenAPIV3.ServerObject[];
  security?: OpenAPIV3.SecurityRequirementObject[];
}

export function getOpenApiInfoFromEnv(): IntterraOpenAPIOptions {
  const env = process.env as unknown as Partial<EnvironmentVariables>;

  const version = env.OPEN_API_INFO_VERSION ?? '1.0.0';

  return {
    ui: {
      swaggerUI: {
        enabled: env.OPEN_API_UI_SWAGGER_ENABLED !== 'false',
        routePrefix: (env.OPEN_API_UI_SWAGGER_ROUTE_PREFIX as `/${string}`) ?? '/docs',
        ...(env.OPEN_API_UI_SWAGGER_INDEX_PREFIX != null && {
          indexPrefix: env.OPEN_API_UI_SWAGGER_INDEX_PREFIX as `/${string}`,
        }),
      },
      scalar: {
        enabled: env.OPEN_API_UI_SCALAR_ENABLED !== 'false',
        routePrefix: (env.OPEN_API_UI_SCALAR_ROUTE_PREFIX as `/${string}`) ?? '/api-reference',
      },
    },
    info: {
      title: env.OPEN_API_INFO_TITLE ?? 'API',
      version,
      ...(env.OPEN_API_INFO_DESCRIPTION != null && { description: env.OPEN_API_INFO_DESCRIPTION }),
      ...(env.OPEN_API_INFO_TERMS_OF_SERVICE != null && { termsOfService: env.OPEN_API_INFO_TERMS_OF_SERVICE }),
      ...(env.OPEN_API_INFO_CONTACT_NAME != null ||
      env.OPEN_API_INFO_CONTACT_URL != null ||
      env.OPEN_API_INFO_CONTACT_EMAIL != null
        ? {
            contact: {
              ...(env.OPEN_API_INFO_CONTACT_NAME != null && { name: env.OPEN_API_INFO_CONTACT_NAME }),
              ...(env.OPEN_API_INFO_CONTACT_URL != null && { url: env.OPEN_API_INFO_CONTACT_URL }),
              ...(env.OPEN_API_INFO_CONTACT_EMAIL != null && { email: env.OPEN_API_INFO_CONTACT_EMAIL }),
            },
          }
        : {}),
      ...(env.OPEN_API_INFO_LICENSE_NAME != null
        ? {
            license: {
              name: env.OPEN_API_INFO_LICENSE_NAME,
              ...(env.OPEN_API_INFO_LICENSE_URL != null && { url: env.OPEN_API_INFO_LICENSE_URL }),
            },
          }
        : {}),
    },
    ...(env.OPEN_API_SERVER_URL != null && {
      servers: [
        {
          url: env.OPEN_API_SERVER_URL,
          ...(env.OPEN_API_SERVER_DESCRIPTION != null && { description: env.OPEN_API_SERVER_DESCRIPTION }),
        },
      ],
    }),
    security: [{ bearerAuth: [] }],
  };
}
