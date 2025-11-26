import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { getOpenApiInfoFromEnv, type EnvironmentVariables } from './config';

const EMPTY_OPEN_API_ENV: Partial<Record<keyof EnvironmentVariables, string | undefined>> = {
  OPEN_API_UI_SWAGGER_ENABLED: undefined,
  OPEN_API_UI_SWAGGER_ROUTE_PREFIX: undefined,
  OPEN_API_UI_SCALAR_ENABLED: undefined,
  OPEN_API_UI_SCALAR_ROUTE_PREFIX: undefined,
  OPEN_API_INFO_TITLE: undefined,
  OPEN_API_INFO_VERSION: undefined,
  OPEN_API_INFO_DESCRIPTION: undefined,
  OPEN_API_INFO_TERMS_OF_SERVICE: undefined,
  OPEN_API_INFO_CONTACT_NAME: undefined,
  OPEN_API_INFO_CONTACT_URL: undefined,
  OPEN_API_INFO_CONTACT_EMAIL: undefined,
  OPEN_API_INFO_LICENSE_NAME: undefined,
  OPEN_API_INFO_LICENSE_URL: undefined,
  OPEN_API_SERVER_URL: undefined,
  OPEN_API_SERVER_DESCRIPTION: undefined,
};

function clearOpenApiEnv(): void {
  for (const [key, value] of Object.entries(EMPTY_OPEN_API_ENV)) {
    vi.stubEnv(key as keyof EnvironmentVariables, value);
  }
}

function stubOpenApiEnv(overrides: Partial<EnvironmentVariables>): void {
  for (const [key, value] of Object.entries(overrides)) {
    vi.stubEnv(key as keyof EnvironmentVariables, value);
  }
}

describe('getOpenApiInfoFromEnv', () => {
  beforeEach(() => {
    vi.unstubAllEnvs();
    clearOpenApiEnv();
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('returns default configuration when no environment variables are provided', () => {
    const config = getOpenApiInfoFromEnv();

    expect(config.ui?.swaggerUI).toEqual({ enabled: true, routePrefix: '/docs' });
    expect(config.ui?.scalar).toEqual({ enabled: true, routePrefix: '/api-reference' });
    expect(config.info.title).toBe('API');
    expect(config.info.version).toBe('1.0.0');
    expect(config.info).not.toHaveProperty('description');
    expect(config.info).not.toHaveProperty('contact');
    expect(config.info).not.toHaveProperty('license');
    expect(config.servers).toBeUndefined();
    expect(config.security).toEqual([{ bearerAuth: [] }]);
  });

  it('applies environment overrides for all supported fields', () => {
    stubOpenApiEnv({
      OPEN_API_UI_SWAGGER_ENABLED: 'false',
      OPEN_API_UI_SWAGGER_ROUTE_PREFIX: '/swagger',
      OPEN_API_UI_SCALAR_ENABLED: 'false',
      OPEN_API_UI_SCALAR_ROUTE_PREFIX: '/scalar',
      OPEN_API_INFO_TITLE: 'Attachment API',
      OPEN_API_INFO_VERSION: '2.5.0',
      OPEN_API_INFO_DESCRIPTION: 'Attachment service API',
      OPEN_API_INFO_TERMS_OF_SERVICE: 'https://example.com/tos',
      OPEN_API_INFO_CONTACT_NAME: 'Intterra Support',
      OPEN_API_INFO_CONTACT_URL: 'https://example.com/support',
      OPEN_API_INFO_CONTACT_EMAIL: 'support@example.com',
      OPEN_API_INFO_LICENSE_NAME: 'MIT',
      OPEN_API_INFO_LICENSE_URL: 'https://example.com/license',
      OPEN_API_SERVER_URL: 'https://api.example.com',
      OPEN_API_SERVER_DESCRIPTION: 'Primary server',
    });

    const config = getOpenApiInfoFromEnv();

    expect(config.ui?.swaggerUI).toEqual({ enabled: false, routePrefix: '/swagger' });
    expect(config.ui?.scalar).toEqual({ enabled: false, routePrefix: '/scalar' });
    expect(config.info.title).toBe('Attachment API');
    expect(config.info.version).toBe('2.5.0');
    expect(config.info.description).toBe('Attachment service API');
    expect(config.info.termsOfService).toBe('https://example.com/tos');
    expect(config.info.contact).toEqual({
      name: 'Intterra Support',
      url: 'https://example.com/support',
      email: 'support@example.com',
    });
    expect(config.info.license).toEqual({ name: 'MIT', url: 'https://example.com/license' });
    expect(config.servers).toEqual([{ url: 'https://api.example.com', description: 'Primary server' }]);
  });
});
