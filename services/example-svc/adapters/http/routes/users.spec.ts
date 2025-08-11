import type { MockedObject } from 'vitest';
import { describe, it, beforeEach, expect, vi } from 'vitest';
import userRoutes from './users';
import type { FastifyInstance } from 'fastify';
import type { UserAttributes } from '@domain/entities';
import { User } from '@domain/entities';
import { buildFastifyTestServer } from '../tests/server-factory';
import { UUID } from '@intterra/shared-domain/value-objects';
import type { IUserService } from '@domain/interfaces';

// Helper to create a mock user entity
function createMockUser(overrides: Partial<UserAttributes> = {}): User {
  return new User(
    {
      email: 'test@example.com',
      ...overrides,
    },
    {
      id: new UUID(),
      createdAt: new Date('2024-01-01T00:00:00.000Z'),
      updatedAt: new Date('2024-01-01T00:00:00.000Z'),
      createdBy: new UUID(),
      updatedBy: new UUID(),
    }
  );
}

// Helper to create a Fastify instance with mocked DI
function buildFastifyWithUserService(userService: MockedObject<IUserService>): FastifyInstance {
  const fastify = buildFastifyTestServer();
  fastify.decorate('diContainer', { userService });
  fastify.decorateRequest('diContainer', { getter: () => ({ userService }) });
  fastify.register(userRoutes);
  return fastify;
}

describe('users routes', () => {
  let userService: MockedObject<IUserService>;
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
        attributes: {
          email: users[0].email,
        },
        createdAt: users[0].createdAt.toISOString(),
        updatedAt: users[0].updatedAt.toISOString(),
        createdBy: users[0].createdBy.attributes.value,
        updatedBy: users[0].updatedBy.attributes.value,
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
      attributes: {
        email: user.email,
      },
      createdAt: user.createdAt.toISOString(),
      updatedAt: user.updatedAt.toISOString(),
      createdBy: user.createdBy.attributes.value,
      updatedBy: user.updatedBy.attributes.value,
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
      attributes: {
        email: user.email,
      },
      createdAt: user.createdAt.toISOString(),
      updatedAt: user.updatedAt.toISOString(),
      createdBy: user.createdBy.attributes.value,
      updatedBy: user.updatedBy.attributes.value,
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
      attributes: {
        email: user.email,
      },
      createdAt: user.createdAt.toISOString(),
      updatedAt: user.updatedAt.toISOString(),
      createdBy: user.createdBy.attributes.value,
      updatedBy: user.updatedBy.attributes.value,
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
      attributes: {
        email: user.email,
      },
      createdAt: user.createdAt.toISOString(),
      updatedAt: user.updatedAt.toISOString(),
      createdBy: user.createdBy.attributes.value,
      updatedBy: user.updatedBy.attributes.value,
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
