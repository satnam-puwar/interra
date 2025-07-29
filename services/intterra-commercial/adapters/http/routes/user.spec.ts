// import { describe, it, beforeEach, expect, vi } from 'vitest';
// import userRoutes from './user';
// import type { FastifyInstance } from 'fastify';
// import { buildFastifyTestServer } from '../tests/server-factory';
// import { User } from '@domain/entities/user';
// import { UUID } from '@intterra/shared-domain/value-objects';
// import type { IUserService, IOauth2Service, IOauth2Repository, ITenantService } from '@domain/interfaces';
// import jwt from 'jsonwebtoken';

// const jwtSecret = 'test-secret';
// process.env.JWT_SECRET = jwtSecret;

// function generateAuthToken(userId: string) {
//   return jwt.sign(
//     { 
//       sessionId: 'test-session',
//       userId: { attributes: { value: userId } },
//       externalAuthUserId: 'external-id',
//       isSystemApplicationUser: false,
//       iat: Math.floor(Date.now() / 1000)
//     },
//     jwtSecret
//   );
// }

// // Helper to create a mock user
// function createMockUser(overrides: Partial<User['attributes']> = {}): User {
//   return new User(
//     {
//       authId: 'auth123',
//       firstName: 'John',
//       middleName: null,
//       lastName: 'Doe',
//       email: 'john.doe@example.com',
//       username: 'johndoe',
//       mfaName: null,
//       mfaEnable: false,
//       isSystemApplicationUser: false,
//       isActive: true,
//       createdBy: 'system',
//       ...overrides,
//     },
//     new UUID(),
//     new Date('2024-01-01T00:00:00.000Z'),
//     new Date('2024-01-01T00:00:00.000Z')
//   );
// }

// interface MockUserService extends IUserService {
//   createUser: ReturnType<typeof vi.fn>;
//   getUserById: ReturnType<typeof vi.fn>;
//   getUserByEmail: ReturnType<typeof vi.fn>;
//   updateUserById: ReturnType<typeof vi.fn>;
//   activateUser: ReturnType<typeof vi.fn>;
//   deactivateUser: ReturnType<typeof vi.fn>;
//   createUserWithRolesAndGroups: ReturnType<typeof vi.fn>;
// }

// // Helper to create a Fastify instance with mocked DI
// function buildFastifyWithUserService(userService: MockUserService): FastifyInstance {
//   const fastify = buildFastifyTestServer();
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
//   const mockTenantService: ITenantService = {
//     createTenant: vi.fn(),
//     getTenantById: vi.fn(),
//     updateTenantById: vi.fn(),
//     activateTenant: vi.fn(),
//     deactivateTenant: vi.fn(),
//     activateTenantModule: vi.fn(),
//     deactivateTenantModule: vi.fn(),
//     getModulesForTenant: vi.fn(),
//     searchTenantsWithModules: vi.fn()
//   };

//   fastify.decorate('diContainer', { 
//     userService,
//     externalUserService: mockExternalUserService,
//     externalAuthRepo: mockExternalAuthRepo,
//     tenantService: mockTenantService
//   });
//   fastify.decorateRequest('diContainer', { 
//     getter: () => ({ 
//       userService,
//       externalUserService: mockExternalUserService,
//       externalAuthRepo: mockExternalAuthRepo,
//       tenantService: mockTenantService
//     }) 
//   });
//   fastify.register(userRoutes);
//   return fastify;
// }

// describe('user routes', () => {
//   let userService: MockUserService;
//   let fastify: FastifyInstance;

//   beforeEach(async () => {
//     userService = {
//       createUser: vi.fn(),
//       getUserById: vi.fn(),
//       getUserByEmail: vi.fn(),
//       updateUserById: vi.fn(),
//       activateUser: vi.fn(),
//       deactivateUser: vi.fn(),
//       createUserWithRolesAndGroups: vi.fn(),
//     };
//     fastify = buildFastifyWithUserService(userService);
//     await fastify.ready();
//   });

//   it('POST / creates a user with roles and groups', async () => {
//     const user = createMockUser();
//     userService.createUserWithRolesAndGroups.mockResolvedValue(user);
    
//     const userId = new UUID().attributes.value;
//     const token = generateAuthToken(userId);
    
//     const payload = {
//       firstName: 'John',
//       lastName: 'Doe',
//       email: 'john.doe@example.com',
//       username: 'johndoe',
//       password: 'password123',
//       tenantId: new UUID().attributes.value,
//       roleIds: [new UUID().attributes.value],
//       groupIds: [new UUID().attributes.value]
//     };

//     const res = await fastify.inject({
//       method: 'POST',
//       url: '/',
//       payload,
//       headers: {
//         authorization: `Bearer ${token}`
//       }
//     });

//     expect(res.statusCode).toBe(201);
//     expect(JSON.parse(res.body)).toEqual({
//       id: user.id.attributes.value,
//       email: user.email,
//       username: user.username,
//       firstName: user.firstName,
//       lastName: user.lastName,
//     });
//     expect(userService.createUserWithRolesAndGroups).toHaveBeenCalledWith({
//       ...payload,
//       authId: '',
//       createdBy: userId
//     });
//   });

//   it('POST / returns 401 without authentication', async () => {
//     const payload = {
//       firstName: 'John',
//       lastName: 'Doe',
//       email: 'john.doe@example.com',
//       username: 'johndoe',
//       password: 'password123',
//       tenantId: new UUID().attributes.value
//     };

//     const res = await fastify.inject({
//       method: 'POST',
//       url: '/',
//       payload
//     });

//     expect(res.statusCode).toBe(401);
//     expect(JSON.parse(res.body).message).toMatch(/authorization header is missing/i);
//   });

//   it('POST / returns 404 if user ID is missing from token', async () => {
//     const token = jwt.sign(
//       { 
//         sessionId: 'test-session',
//         externalAuthUserId: 'external-id',
//         isSystemApplicationUser: false,
//         iat: Math.floor(Date.now() / 1000)
//       },
//       jwtSecret
//     );

//     const payload = {
//       firstName: 'John',
//       lastName: 'Doe',
//       email: 'john.doe@example.com',
//       username: 'johndoe',
//       password: 'password123',
//       tenantId: new UUID().attributes.value
//     };

//     const res = await fastify.inject({
//       method: 'POST',
//       url: '/',
//       payload,
//       headers: {
//         authorization: `Bearer ${token}`
//       }
//     });

//     expect(res.statusCode).toBe(404);
//     expect(JSON.parse(res.body).message).toMatch(/UserId not found/i);
//   });

//   it('POST / validates required fields', async () => {
//     const userId = new UUID().attributes.value;
//     const token = generateAuthToken(userId);

//     const invalidPayload = {
//       firstName: 'John'
//       // Missing required fields
//     };

//     const res = await fastify.inject({
//       method: 'POST',
//       url: '/',
//       payload: invalidPayload,
//       headers: {
//         authorization: `Bearer ${token}`
//       }
//     });

//     expect(res.statusCode).toBe(400);
//     const error = JSON.parse(res.body);
//     expect(error).toHaveProperty('message');
//     expect(error.message).toContain('required');
//   });

//   it('POST / validates email format', async () => {
//     const userId = new UUID().attributes.value;
//     const token = generateAuthToken(userId);

//     const payload = {
//       firstName: 'John',
//       lastName: 'Doe',
//       email: 'invalid-email',
//       username: 'johndoe',
//       password: 'password123',
//       tenantId: new UUID().attributes.value
//     };

//     const res = await fastify.inject({
//       method: 'POST',
//       url: '/',
//       payload,
//       headers: {
//         authorization: `Bearer ${token}`
//       }
//     });

//     expect(res.statusCode).toBe(400);
//     const error = JSON.parse(res.body);
//     expect(error).toHaveProperty('message');
//     expect(error.message).toContain('email');
//   });

//   it('POST / validates UUID format for tenantId', async () => {
//     const userId = new UUID().attributes.value;
//     const token = generateAuthToken(userId);

//     const payload = {
//       firstName: 'John',
//       lastName: 'Doe',
//       email: 'john.doe@example.com',
//       username: 'johndoe',
//       password: 'password123',
//       tenantId: 'invalid-uuid'
//     };

//     const res = await fastify.inject({
//       method: 'POST',
//       url: '/',
//       payload,
//       headers: {
//         authorization: `Bearer ${token}`
//       }
//     });

//     expect(res.statusCode).toBe(400);
//     const error = JSON.parse(res.body);
//     expect(error).toHaveProperty('message');
//     expect(error.message).toContain('uuid');
//   });

//   it('POST / handles service errors appropriately', async () => {
//     const userId = new UUID().attributes.value;
//     const token = generateAuthToken(userId);

//     userService.createUserWithRolesAndGroups.mockRejectedValue(new Error('Service error'));
    
//     const payload = {
//       firstName: 'John',
//       lastName: 'Doe',
//       email: 'john.doe@example.com',
//       username: 'johndoe',
//       password: 'password123',
//       tenantId: new UUID().attributes.value
//     };

//     const res = await fastify.inject({
//       method: 'POST',
//       url: '/',
//       payload,
//       headers: {
//         authorization: `Bearer ${token}`
//       }
//     });

//     expect(res.statusCode).toBe(500);
//     const error = JSON.parse(res.body);
//     expect(error).toHaveProperty('message');
//   });
// });