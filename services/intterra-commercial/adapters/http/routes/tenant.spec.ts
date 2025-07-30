// import { describe, it, beforeEach, expect, vi } from 'vitest';
// import tenantRoutes from './tenant';
// import type { FastifyInstance } from 'fastify';
// import { buildFastifyTestServer } from '../tests/server-factory';
// import { Tenant } from '@domain/entities/tenant';
// import { UUID } from '@intterra/shared-domain/value-objects';
// import type { IUserService, IOauth2Service, IOauth2Repository, ITenantService } from '@domain/interfaces';
// import type { TenantDTO, TenantWithModulesDTO } from '@app/dtos';
// import type { Mock } from 'vitest';
// import jwt from 'jsonwebtoken';

// // Mock data and helpers
// const jwtSecret = 'f2a6f8b9e1c4d7e0a3b5c7d9e2f4a6b8c0d2e4f6a8b0c2d4e6f8a0b1c3d5e7f9a1b3c5d7e9f1a3b5c
// 7d9e1f3a5b7c9d1e3f5a7b9c1d3e5f7a9b1c3d3e5f7a9b';
// // process.env.JWT_SECRET = jwtSecret;

// function generateAuthToken(userId: string): string {
//   return jwt.sign(
//     {
//       sessionId: 'test-session',
//       userId: { attributes: { value: userId } },
//       externalAuthUserId: 'external-id',
//       isSystemApplicationUser: false,
//       iat: Math.floor(Date.now() / 1000),
//       email: 'test@example.com'
//     },
//     jwtSecret,
//     { expiresIn: '1h' }
//   );
// }

// function createMockTenant(overrides: Partial<Tenant['attributes']> = {}): Tenant {
//   return new Tenant(
//     {
//       tenantName: 'Test Tenant',
//       contactEmail: 'contact@test.com',
//       address: 'Test Address',
//       phoneNumber: '1234567890',
//       defaultRegion: 'us-east-1',
//       storageLocation: 's3://test-bucket',
//       isActive: true,
//       createdBy: 'f47ac10b-58cc-4372-a567-0e02b2c3d479',
//       ...overrides,
//     },
//     new UUID(),
//     new Date('2024-01-01T00:00:00.000Z'),
//     new Date('2024-01-01T00:00:00.000Z')
//   );
// }

// interface MockTenantService extends Omit<ITenantService, keyof {
//   createTenant: any;
//   getTenantById: any;
//   updateTenantById: any;
//   activateTenant: any;
//   deactivateTenant: any;
//   activateTenantModule: any;
//   deactivateTenantModule: any;
//   getModulesForTenant: any;
//   searchTenantsWithModules: any;
// }> {
//   createTenant: Mock;
//   getTenantById: Mock;
//   updateTenantById: Mock;
//   activateTenant: Mock;
//   deactivateTenant: Mock;
//   activateTenantModule: Mock;
//   deactivateTenantModule: Mock;
//   getModulesForTenant: Mock;
//   searchTenantsWithModules: Mock;
// }

// function buildFastifyWithTenantService(tenantService: MockTenantService): FastifyInstance {
//   const fastify = buildFastifyTestServer();

//   // Mock all required services
//   const mockUserService: IUserService = {
//     createUser: vi.fn(),
//     getUserById: vi.fn(),
//     getUserByEmail: vi.fn(),
//     updateUserById: vi.fn(),
//     activateUser: vi.fn(),
//     deactivateUser: vi.fn(),
//     createUserWithRolesAndGroups: vi.fn()
//   };

//   const mockExternalUserService: IOauth2Service = {
//     externalAuthUrl: vi.fn(),
//     handleCallback: vi.fn(),
//     externalAuthUserCreate: vi.fn()
//   };

//   const mockExternalAuthRepo: IOauth2Repository = {
//     getAuthUrl: vi.fn(),
//     exchangeCodeForTokens: vi.fn(),
//     decodeIdToken: vi.fn(),
//     createAuthExternalUser: vi.fn()
//   };

//   // Decorate fastify with DI container
//   fastify.decorate('diContainer', {
//     tenantService,
//     userService: mockUserService,
//     externalUserService: mockExternalUserService,
//     externalAuthRepo: mockExternalAuthRepo
//   });

//   fastify.decorateRequest('diContainer', {
//     getter: () => ({
//       tenantService,
//       userService: mockUserService,
//       externalUserService: mockExternalUserService,
//       externalAuthRepo: mockExternalAuthRepo
//     })
//   });

//   // Register routes
//   fastify.register(tenantRoutes);
//   return fastify;
// }

// describe('tenant routes', () => {
//   let tenantService: MockTenantService;
//   let fastify: FastifyInstance;

//   beforeEach(async () => {
//     tenantService = {
//       createTenant: vi.fn(),
//       getTenantById: vi.fn(),
//       updateTenantById: vi.fn(),
//       activateTenant: vi.fn(),
//       deactivateTenant: vi.fn(),
//       activateTenantModule: vi.fn(),
//       deactivateTenantModule: vi.fn(),
//       getModulesForTenant: vi.fn(),
//       searchTenantsWithModules: vi.fn()
//     } as MockTenantService;

//     fastify = buildFastifyWithTenantService(tenantService);
//     await fastify.ready();
//   });

//   describe('POST /', () => {
//     it('should create a tenant with initial admin when authenticated', async () => {
//       const tenant = createMockTenant();
//       const tenantDTO: TenantDTO = {
//         id: tenant.id.attributes.value,
//         createdAt: tenant.createdAt.toISOString(),
//         updatedAt: tenant.updatedAt.toISOString(),
//         tenantName: tenant.tenantName,
//         contactEmail: tenant.contactEmail!,
//         address: tenant.address,
//         phoneNumber: tenant.phoneNumber,
//         defaultRegion: tenant.defaultRegion,
//         storageLocation: tenant.storageLocation,
//         isActive: tenant.isActive,
//         createdBy: tenant.attributes.createdBy!
//       };

//       tenantService.createTenant.mockResolvedValue(tenantDTO);
//       const userId = new UUID().attributes.value;
//       const token = generateAuthToken(userId);

//       const payload = {
//         tenantName: 'Test Tenant',
//         contactEmail: 'contact@test.com',
//         modules: ['module1', 'module2'],
//         address: 'Test Address',
//         phoneNumber: '1234567890',
//         defaultRegion: 'us-east-1',
//         storageLocation: 's3://test-bucket',
//         initialAdmin: {
//           email: 'admin@test.com',
//           temporaryPassword: 'password123',
//           userName: 'admin',
//           firstName: 'Admin',
//           lastName: 'User'
//         }
//       };

//       const res = await fastify.inject({
//         method: 'POST',
//         url: '/',
//         payload,
//         headers: {
//           authorization: `Bearer ${token}`
//         }
//       });

//       expect(res.statusCode).toBe(201);
//       expect(tenantService.createTenant).toHaveBeenCalledWith({
//         ...payload,
//         createdBy: userId
//       });
//     });

//     it('should return 401 when not authenticated', async () => {
//       const res = await fastify.inject({
//         method: 'POST',
//         url: '/',
//         payload: {
//           tenantName: 'Test Tenant',
//           contactEmail: 'contact@test.com',
//           modules: ['module1']
//         }
//       });

//       expect(res.statusCode).toBe(401);
//     });

//     it('should validate required fields', async () => {
//       const userId = new UUID().attributes.value;
//       const token = generateAuthToken(userId);

//       const res = await fastify.inject({
//         method: 'POST',
//         url: '/',
//         payload: { /* missing required fields */ },
//         headers: {
//           authorization: `Bearer ${token}`
//         }
//       });

//       expect(res.statusCode).toBe(400);
//       expect(JSON.parse(res.body)).toHaveProperty('message');
//     });
//   });

//   describe('GET /:tenantId', () => {
//     it('should return a tenant without authentication', async () => {
//       const tenant = createMockTenant();
//       const tenantDTO: TenantDTO = {
//         id: tenant.id.attributes.value,
//         createdAt: tenant.createdAt.toISOString(),
//         updatedAt: tenant.updatedAt.toISOString(),
//         tenantName: tenant.tenantName,
//         contactEmail: tenant.contactEmail!,
//         address: tenant.address,
//         phoneNumber: tenant.phoneNumber,
//         defaultRegion: tenant.defaultRegion,
//         storageLocation: tenant.storageLocation,
//         isActive: tenant.isActive,
//         createdBy: tenant.attributes.createdBy!
//       };

//       tenantService.getTenantById.mockResolvedValue(tenantDTO);

//       const res = await fastify.inject({
//         method: 'GET',
//         url: `/${tenant.id.attributes.value}`
//       });

//       expect(res.statusCode).toBe(200);
//       expect(JSON.parse(res.body)).toEqual(tenantDTO);
//     });

//     it('should return 404 when tenant not found', async () => {
//       tenantService.getTenantById.mockResolvedValue(null);

//       const res = await fastify.inject({
//         method: 'GET',
//         url: '/nonexistent-tenant'
//       });

//       expect(res.statusCode).toBe(404);
//     });
//   });

//   describe('GET /:tenantId/modules', () => {
//     it('should return tenant modules without authentication', async () => {
//       const modules = [
//         {
//           id: new UUID().attributes.value,
//           name: 'Test Module',
//           description: 'Test Description',
//           isCoreModule: false,
//           isActive: true
//         }
//       ];

//       tenantService.getModulesForTenant.mockResolvedValue(modules);

//       const res = await fastify.inject({
//         method: 'GET',
//         url: '/test-tenant-id/modules'
//       });

//       expect(res.statusCode).toBe(200);
//       expect(JSON.parse(res.body)).toEqual(modules);
//     });
//   });

//   describe('PUT /:tenantId/activate', () => {
//     it('should activate a tenant when authenticated', async () => {
//       const tenant = createMockTenant();
//       tenantService.activateTenant.mockResolvedValue(tenant);

//       const userId = new UUID().attributes.value;
//       const token = generateAuthToken(userId);

//       const res = await fastify.inject({
//         method: 'PUT',
//         url: `/${tenant.id.attributes.value}/activate`,
//         headers: {
//           authorization: `Bearer ${token}`
//         }
//       });

//       expect(res.statusCode).toBe(200);
//       expect(tenantService.activateTenant).toHaveBeenCalledWith(tenant.id.attributes.value);
//     });

//     it('should return 401 when not authenticated', async () => {
//       const res = await fastify.inject({
//         method: 'PUT',
//         url: '/test-tenant-id/activate'
//       });

//       expect(res.statusCode).toBe(401);
//     });
//   });

//   describe('PUT /:tenantId/deactivate', () => {
//     it('should deactivate a tenant when authenticated', async () => {
//       const tenant = createMockTenant({ isActive: false });
//       tenantService.deactivateTenant.mockResolvedValue(tenant);

//       const userId = new UUID().attributes.value;
//       const token = generateAuthToken(userId);

//       const res = await fastify.inject({
//         method: 'PUT',
//         url: `/${tenant.id.attributes.value}/deactivate`,
//         headers: {
//           authorization: `Bearer ${token}`
//         }
//       });

//       expect(res.statusCode).toBe(200);
//       expect(tenantService.deactivateTenant).toHaveBeenCalledWith(tenant.id.attributes.value);
//     });
//   });

//   describe('PUT /:tenantId/activate/:moduleId', () => {
//     it('should activate a tenant module when authenticated', async () => {
//       const modules = [
//         {
//           id: 'module1',
//           name: 'Test Module',
//           description: 'Test Description',
//           isCoreModule: false,
//           isActive: true
//         }
//       ];
//       tenantService.activateTenantModule.mockResolvedValue(modules);

//       const userId = new UUID().attributes.value;
//       const token = generateAuthToken(userId);

//       const res = await fastify.inject({
//         method: 'PUT',
//         url: '/test-tenant-id/activate/module1',
//         headers: {
//           authorization: `Bearer ${token}`
//         }
//       });

//       expect(res.statusCode).toBe(200);
//       expect(tenantService.activateTenantModule).toHaveBeenCalledWith('test-tenant-id', 'module1');
//     });
//   });

//   describe('PUT /:tenantId/deactivate/:moduleId', () => {
//     it('should deactivate a tenant module when authenticated', async () => {
//       const modules = [
//         {
//           id: 'module1',
//           name: 'Test Module',
//           description: 'Test Description',
//           isCoreModule: false,
//           isActive: false
//         }
//       ];
//       tenantService.deactivateTenantModule.mockResolvedValue(modules);

//       const userId = new UUID().attributes.value;
//       const token = generateAuthToken(userId);

//       const res = await fastify.inject({
//         method: 'PUT',
//         url: '/test-tenant-id/deactivate/module1',
//         headers: {
//           authorization: `Bearer ${token}`
//         }
//       });

//       expect(res.statusCode).toBe(200);
//       expect(tenantService.deactivateTenantModule).toHaveBeenCalledWith('test-tenant-id', 'module1');
//     });
//   });

//   describe('GET / (search)', () => {
//     it('should search tenants with modules without authentication', async () => {
//       const tenants: TenantWithModulesDTO[] = [{
//         tenantId: new UUID().attributes.value,
//         tenantName: 'Test Tenant',
//         modules: [{
//           moduleId: 'module1',
//           name: 'Test Module',
//           description: 'Test Description',
//           isCoreModule: false,
//           isActive: true
//         }]
//       }];

//       tenantService.searchTenantsWithModules.mockResolvedValue(tenants);

//       const res = await fastify.inject({
//         method: 'GET',
//         url: '/?search=test'
//       });

//       expect(res.statusCode).toBe(200);
//       expect(JSON.parse(res.body)).toEqual(tenants);
//     });

//     it('should return empty array when no tenants found', async () => {
//       tenantService.searchTenantsWithModules.mockResolvedValue([]);

//       const res = await fastify.inject({
//         method: 'GET',
//         url: '/?search=nonexistent'
//       });

//       expect(res.statusCode).toBe(200);
//       expect(JSON.parse(res.body)).toEqual([]);
//     });
//   });
// });