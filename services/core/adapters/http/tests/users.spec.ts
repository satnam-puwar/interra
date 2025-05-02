import { describe, it, beforeEach, expect, vi } from 'vitest';
import userRoutes from '../routes/users';
import type { FastifyInstance } from 'fastify';
import { User } from '@domain/entities';
import { buildFastifyTestServer } from './server-factory';

// Helper to create a mock user entity
function createMockUser(overrides: Partial<User> = {}): User {
  return new User({
    id: '11111111-1111-1111-1111-111111111111',
    email: 'test@example.com',
    createdAt: new Date('2024-01-01T00:00:00.000Z'),
    updatedAt: new Date('2024-01-01T00:00:00.000Z'),
    ...overrides,
  });
}

interface MockUserService {
  getAllUsers: ReturnType<typeof vi.fn>;
  createUser: ReturnType<typeof vi.fn>;
  getUserById: ReturnType<typeof vi.fn>;
  upsertUser: ReturnType<typeof vi.fn>;
  updateUser: ReturnType<typeof vi.fn>;
  deleteUser: ReturnType<typeof vi.fn>;
}

// Helper to create a Fastify instance with mocked DI
function buildFastifyWithUserService(userService: MockUserService): FastifyInstance {
  const fastify = buildFastifyTestServer();
  fastify.decorate('diContainer', { userService });
  fastify.decorateRequest('diContainer', { getter: () => ({ userService }) });
  fastify.register(userRoutes);
  return fastify;
}

describe('users routes', () => {
  let userService: MockUserService;
  let fastify: FastifyInstance;

  beforeEach(async () => {
    userService = {
      getAllUsers: vi.fn(),
      createUser: vi.fn(),
      getUserById: vi.fn(),
      upsertUser: vi.fn(),
      updateUser: vi.fn(),
      deleteUser: vi.fn(),
    };
    fastify = buildFastifyWithUserService(userService);
    await fastify.ready();
  });

  it('GET /users returns all users', async () => {
    const users = [createMockUser()];
    userService.getAllUsers.mockResolvedValue(users);
    const res = await fastify.inject({ method: 'GET', url: '/' });
    expect(res.statusCode).toBe(200);
    expect(JSON.parse(res.body)).toEqual([
      {
        id: users[0].id.attributes.value,
        email: users[0].email,
        createdAt: users[0].createdAt.toISOString(),
        updatedAt: users[0].updatedAt.toISOString(),
      },
    ]);
  });

  it('POST /users creates a user', async () => {
    const user = createMockUser();
    userService.createUser.mockResolvedValue(user);
    const res = await fastify.inject({
      method: 'POST',
      url: '/',
      payload: { email: user.email },
    });
    expect(res.statusCode).toBe(201);
    expect(JSON.parse(res.body)).toEqual({
      id: user.id.attributes.value,
      email: user.email,
      createdAt: user.createdAt.toISOString(),
      updatedAt: user.updatedAt.toISOString(),
    });
  });

  it('GET /users/:id returns a user', async () => {
    const user = createMockUser();
    userService.getUserById.mockResolvedValue(user);
    const res = await fastify.inject({
      method: 'GET',
      url: `/${user.id.attributes.value}`,
    });
    expect(res.statusCode).toBe(200);
    expect(JSON.parse(res.body)).toEqual({
      id: user.id.attributes.value,
      email: user.email,
      createdAt: user.createdAt.toISOString(),
      updatedAt: user.updatedAt.toISOString(),
    });
  });

  it('GET /users/:id returns 404 if not found', async () => {
    userService.getUserById.mockResolvedValue(null);
    const res = await fastify.inject({
      method: 'GET',
      url: '/22222222-2222-2222-2222-222222222222',
    });
    expect(res.statusCode).toBe(404);
    expect(JSON.parse(res.body).message).toMatch(/not found/i);
  });

  it('PUT /users/:id updates a user', async () => {
    const user = createMockUser();
    userService.upsertUser.mockResolvedValue(user);
    const res = await fastify.inject({
      method: 'PUT',
      url: `/${user.id.attributes.value}`,
      payload: { email: user.email },
    });
    expect(res.statusCode).toBe(200);
    expect(JSON.parse(res.body)).toEqual({
      id: user.id.attributes.value,
      email: user.email,
      createdAt: user.createdAt.toISOString(),
      updatedAt: user.updatedAt.toISOString(),
    });
  });

  it('PATCH /users/:id partially updates a user', async () => {
    const user = createMockUser();
    userService.updateUser.mockResolvedValue(user);
    const res = await fastify.inject({
      method: 'PATCH',
      url: `/${user.id.attributes.value}`,
      payload: { email: user.email },
    });
    expect(res.statusCode).toBe(200);
    expect(JSON.parse(res.body)).toEqual({
      id: user.id.attributes.value,
      email: user.email,
      createdAt: user.createdAt.toISOString(),
      updatedAt: user.updatedAt.toISOString(),
    });
  });

  it('DELETE /users/:id deletes a user', async () => {
    userService.deleteUser.mockResolvedValue(undefined);
    const res = await fastify.inject({
      method: 'DELETE',
      url: '/11111111-1111-1111-1111-111111111111',
    });
    expect(res.statusCode).toBe(204);
    expect(res.body).toBe('');
  });
});
