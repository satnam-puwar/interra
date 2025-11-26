import type { FastifyInstance } from 'fastify';
import Fastify from 'fastify';
import type { OpenAPIV3 } from 'openapi-types';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import intterraOpenapi from './intterra-openapi';
import type { IntterraOpenAPIOptions } from './config';

describe('intterra-openapi plugin', () => {
  let fastify: FastifyInstance;

  beforeEach(() => {
    fastify = Fastify();
  });

  afterEach(async () => {
    await fastify.close();
  });

  it('should register with minimal required configuration', async () => {
    const options: IntterraOpenAPIOptions = {
      info: {
        title: 'Test API',
        version: '1.0.0',
      },
    };

    await fastify.register(intterraOpenapi, options);
    await fastify.ready();

    expect(fastify.hasDecorator('swagger')).toBe(true);
  });

  it('should register swagger UI by default', async () => {
    const options: IntterraOpenAPIOptions = {
      info: {
        title: 'Test API',
        version: '1.0.0',
      },
    };

    await fastify.register(intterraOpenapi, options);
    await fastify.ready();

    // Check that Swagger UI route is registered
    const response = await fastify.inject({
      method: 'GET',
      url: '/docs',
    });

    expect(response.statusCode).toBe(200);
  });

  it('should register scalar UI by default', async () => {
    const options: IntterraOpenAPIOptions = {
      info: {
        title: 'Test API',
        version: '1.0.0',
      },
    };

    await fastify.register(intterraOpenapi, options);
    await fastify.ready();

    // Check that Scalar route is registered
    const response = await fastify.inject({
      method: 'GET',
      url: '/api-reference',
    });

    expect(response.statusCode).toBe(301);
  });

  it('should use custom swagger UI route prefix', async () => {
    const options: IntterraOpenAPIOptions = {
      info: {
        title: 'Test API',
        version: '1.0.0',
      },
      ui: {
        swaggerUI: {
          enabled: true,
          routePrefix: '/swagger',
        },
      },
    };

    await fastify.register(intterraOpenapi, options);
    await fastify.ready();

    const response = await fastify.inject({
      method: 'GET',
      url: '/swagger',
    });

    expect(response.statusCode).toBe(200);
  });

  it('should use custom scalar route prefix', async () => {
    const options: IntterraOpenAPIOptions = {
      info: {
        title: 'Test API',
        version: '1.0.0',
      },
      ui: {
        scalar: {
          enabled: true,
          routePrefix: '/scalar',
        },
      },
    };

    await fastify.register(intterraOpenapi, options);
    await fastify.ready();

    const response = await fastify.inject({
      method: 'GET',
      url: '/scalar',
    });

    expect(response.statusCode).toBe(301);
  });

  it('should disable swagger UI when enabled is false', async () => {
    const options: IntterraOpenAPIOptions = {
      info: {
        title: 'Test API',
        version: '1.0.0',
      },
      ui: {
        swaggerUI: {
          enabled: false,
        },
      },
    };

    await fastify.register(intterraOpenapi, options);
    await fastify.ready();

    const response = await fastify.inject({
      method: 'GET',
      url: '/docs',
    });

    expect(response.statusCode).toBe(404);
  });

  it('should disable scalar UI when enabled is false', async () => {
    const options: IntterraOpenAPIOptions = {
      info: {
        title: 'Test API',
        version: '1.0.0',
      },
      ui: {
        scalar: {
          enabled: false,
        },
      },
    };

    await fastify.register(intterraOpenapi, options);
    await fastify.ready();

    const response = await fastify.inject({
      method: 'GET',
      url: '/api-reference',
    });

    expect(response.statusCode).toBe(404);
  });

  it('should include custom info fields in OpenAPI spec', async () => {
    const options: IntterraOpenAPIOptions = {
      info: {
        title: 'Custom API',
        version: '2.5.0',
        description: 'This is a custom API',
        termsOfService: 'https://example.com/tos',
        contact: {
          name: 'Support Team',
          url: 'https://example.com/support',
          email: 'support@example.com',
        },
        license: {
          name: 'MIT',
          url: 'https://example.com/license',
        },
      },
    };

    await fastify.register(intterraOpenapi, options);
    await fastify.ready();

    const spec = fastify.swagger();

    expect(spec.info.title).toBe('Custom API');
    expect(spec.info.version).toBe('2.5.0');
    expect(spec.info.description).toBe('This is a custom API');
    expect(spec.info.termsOfService).toBe('https://example.com/tos');
    expect(spec.info.contact).toEqual({
      name: 'Support Team',
      url: 'https://example.com/support',
      email: 'support@example.com',
    });
    expect(spec.info.license).toEqual({
      name: 'MIT',
      url: 'https://example.com/license',
    });
  });

  it('should include custom servers in OpenAPI spec', async () => {
    const options: IntterraOpenAPIOptions = {
      info: {
        title: 'Test API',
        version: '1.0.0',
      },
      servers: [
        {
          url: 'https://api.example.com',
          description: 'Production server',
        },
        {
          url: 'https://staging.example.com',
          description: 'Staging server',
        },
      ],
    };

    await fastify.register(intterraOpenapi, options);
    await fastify.ready();

    const spec = fastify.swagger() as OpenAPIV3.Document;

    expect(spec.servers).toEqual([
      {
        url: 'https://api.example.com',
        description: 'Production server',
      },
      {
        url: 'https://staging.example.com',
        description: 'Staging server',
      },
    ]);
  });

  it('should default to empty servers array if not provided', async () => {
    const options: IntterraOpenAPIOptions = {
      info: {
        title: 'Test API',
        version: '1.0.0',
      },
    };

    await fastify.register(intterraOpenapi, options);
    await fastify.ready();

    const spec = fastify.swagger() as OpenAPIV3.Document;

    expect(spec.servers).toEqual([]);
  });

  it('should include bearer auth security scheme', async () => {
    const options: IntterraOpenAPIOptions = {
      info: {
        title: 'Test API',
        version: '1.0.0',
      },
    };

    await fastify.register(intterraOpenapi, options);
    await fastify.ready();

    const spec = fastify.swagger() as OpenAPIV3.Document;

    expect(spec.components?.securitySchemes?.bearerAuth).toEqual({
      type: 'http',
      scheme: 'bearer',
      bearerFormat: 'JWT',
    });
  });

  it('should apply default bearer auth security globally', async () => {
    const options: IntterraOpenAPIOptions = {
      info: {
        title: 'Test API',
        version: '1.0.0',
      },
    };

    await fastify.register(intterraOpenapi, options);
    await fastify.ready();

    const spec = fastify.swagger();

    expect(spec.security).toEqual([{ bearerAuth: [] }]);
  });

  it('should allow custom security requirements', async () => {
    const options: IntterraOpenAPIOptions = {
      info: {
        title: 'Test API',
        version: '1.0.0',
      },
      security: [{ bearerAuth: [] }, { apiKey: [] }],
    };

    await fastify.register(intterraOpenapi, options);
    await fastify.ready();

    const spec = fastify.swagger();

    expect(spec.security).toEqual([{ bearerAuth: [] }, { apiKey: [] }]);
  });

  it('should support OpenAPI 3.1.0 specification', async () => {
    const options: IntterraOpenAPIOptions = {
      info: {
        title: 'Test API',
        version: '1.0.0',
      },
    };

    await fastify.register(intterraOpenapi, options);
    await fastify.ready();

    const spec = fastify.swagger() as OpenAPIV3.Document;

    expect(spec.openapi).toBe('3.1.0');
  });
});
