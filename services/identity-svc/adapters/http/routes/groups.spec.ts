import { beforeEach, describe, it, expect, vi } from 'vitest';
import fastify from 'fastify';
import groupRoutes from './groups';

// Mock the getAuthenticatedUser function
vi.mock('@intterra/http', async () => {
  const actual = await vi.importActual('@intterra/http');
  return {
    ...actual,
    getAuthenticatedUser: vi.fn(),
  };
});

describe('group routes', () => {
  let app: any;
  let groupService: any;

  beforeEach(async () => {
    app = fastify();
    groupService = {
      createGroup: vi.fn().mockResolvedValue({
        id: 'g1',
        attributes: { name: 'Test', description: '', tenantId: 't1', isActive: true, roleIds: [] },
      }),
      deleteGroup: vi.fn().mockResolvedValue({
        id: 'g1',
        attributes: { name: 'Test', description: '', tenantId: 't1', isActive: false, roleIds: [] },
      }),
      getGroupsByTenantId: vi.fn().mockResolvedValue([
        {
          id: 'g1',
          attributes: {
            name: 'Test',
            description: '',
            tenantId: 't1',
            isActive: true,
            roleIds: [],
          },
        },
        {
          id: 'g2',
          attributes: {
            name: 'Other',
            description: '',
            tenantId: 't1',
            isActive: true,
            roleIds: [],
          },
        },
      ]),
      getGroupById: vi.fn().mockResolvedValue({
        id: 'g1',
        attributes: { name: 'Test', description: '', tenantId: 't1', isActive: true, roleIds: [] },
      }),
      updateGroup: vi.fn().mockResolvedValue({
        id: 'g1',
        attributes: {
          name: 'Updated',
          description: 'desc',
          tenantId: 't1',
          isActive: true,
          roleIds: [],
        },
      }),
      getGroupMembers: vi.fn().mockResolvedValue({
        members: [
          {
            id: 'u1',
            username: 'alice',
            firstName: 'Alice',
            lastName: 'Smith',
            email: 'alice@example.com',
          },
        ],
        total: 1,
        page: 1,
        pageSize: 10,
      }),
      addUsersToGroup: vi.fn().mockResolvedValue(undefined),
      removeUserFromGroup: vi.fn().mockResolvedValue(undefined),
    };
    app.decorate('diContainer', { groupService });
    app.register(groupRoutes);
    await app.ready();
  });

  it('POST / creates a group', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/',
      payload: { name: 'Test', description: 'desc' },
    });
    expect(res.statusCode).toBe(201);
    expect(groupService.createGroup).toHaveBeenCalled();
  });

  it('DELETE /:id deletes a group', async () => {
    const res = await app.inject({
      method: 'DELETE',
      url: '/g1',
    });
    expect(res.statusCode).toBe(200);
    expect(groupService.deleteGroup).toHaveBeenCalledWith(expect.anything(), expect.anything());
  });

  it('GET / returns all groups', async () => {
    const res = await app.inject({
      method: 'GET',
      url: '/',
    });
    expect(res.statusCode).toBe(200);
    expect(Array.isArray(res.json())).toBe(true);
    expect(groupService.getGroupsByTenantId).toHaveBeenCalled();
  });

  it('GET /:id returns group by id', async () => {
    const res = await app.inject({
      method: 'GET',
      url: '/g1',
    });
    expect(res.statusCode).toBe(200);
    expect(groupService.getGroupById).toHaveBeenCalled();
  });

  it('PATCH /:id updates a group', async () => {
    const res = await app.inject({
      method: 'PATCH',
      url: '/g1',
      payload: { name: 'Updated', description: 'desc' },
    });
    expect(res.statusCode).toBe(200);
    expect(groupService.updateGroup).toHaveBeenCalled();
  });

  it('GET /:groupId/members returns group members', async () => {
    const res = await app.inject({
      method: 'GET',
      url: '/g1/members',
    });
    expect(res.statusCode).toBe(200);
    expect(res.json().members[0]).toHaveProperty('username');
    expect(groupService.getGroupMembers).toHaveBeenCalled();
  });

  it('POST /:groupId/members adds users to group', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/g1/members',
      payload: { userIds: ['u2'] },
    });
    expect(res.statusCode).toBe(201);
    expect(res.json().message).toBe('Users added to group successfully.');
    expect(groupService.addUsersToGroup).toHaveBeenCalledWith('g1', ['u2']);
  });

  it('DELETE /:groupId/members/:userId removes user from group', async () => {
    const res = await app.inject({
      method: 'DELETE',
      url: '/g1/members/u1',
    });
    expect(res.statusCode).toBe(200);
    expect(res.json().message).toBe('User removed from group successfully.');
    expect(groupService.removeUserFromGroup).toHaveBeenCalledWith('g1', 'u1');
  });
});

describe('group routes edge cases', () => {
  let app: any;
  let groupService: any;

  beforeEach(async () => {
    app = fastify();
    groupService = {
      createGroup: vi.fn(),
      deleteGroup: vi.fn(),
      getGroupsByTenantId: vi.fn(),
      getGroupById: vi.fn(),
      updateGroup: vi.fn(),
      getGroupMembers: vi.fn(),
      addUsersToGroup: vi.fn(),
      removeUserFromGroup: vi.fn(),
    };
    app.decorate('diContainer', { groupService });
    app.register(groupRoutes);
    await app.ready();
  });

  it('POST / returns 400 for missing name', async () => {
    groupService.createGroup.mockRejectedValue(new Error('Group name is required'));
    const res = await app.inject({
      method: 'POST',
      url: '/',
      payload: { description: 'desc' },
    });
    expect(res.statusCode).toBe(400);
  });

  it('POST / returns 409 for duplicate group', async () => {
    groupService.createGroup.mockRejectedValue({
      statusCode: 409,
      message: 'Group already exists',
    });
    const res = await app.inject({
      method: 'POST',
      url: '/',
      payload: { name: 'Test', description: 'desc' },
    });
    expect(res.statusCode).toBe(409);
  });

  it('DELETE /:id returns 404 for non-existent group', async () => {
    groupService.deleteGroup.mockResolvedValue(null);
    const res = await app.inject({
      method: 'DELETE',
      url: '/bad-id',
    });
    expect(res.statusCode).toBe(404);
  });

  it('GET /:id returns 404 for non-existent group', async () => {
    groupService.getGroupById.mockResolvedValue(null);
    const res = await app.inject({
      method: 'GET',
      url: '/bad-id',
    });
    expect(res.statusCode).toBe(404);
  });

  it('PATCH /:id returns 400 for invalid payload', async () => {
    groupService.updateGroup.mockRejectedValue(new Error('Invalid payload'));
    const res = await app.inject({
      method: 'PATCH',
      url: '/g1',
      payload: { name: '' },
    });
    expect(res.statusCode).toBe(400);
  });

  it('PATCH /:id returns 404 for non-existent group', async () => {
    groupService.updateGroup.mockRejectedValue({ statusCode: 404, message: 'Group not found' });
    const res = await app.inject({
      method: 'PATCH',
      url: '/bad-id',
      payload: { name: 'Updated' },
    });
    expect(res.statusCode).toBe(404);
  });

  it('GET /:groupId/members returns 404 if no members found', async () => {
    groupService.getGroupMembers.mockResolvedValue({
      members: [],
      total: 0,
      page: 1,
      pageSize: 10,
    });
    const res = await app.inject({
      method: 'GET',
      url: '/g1/members',
    });
    expect(res.statusCode).toBe(404);
  });

  it('POST /:groupId/members returns 400 for empty userIds', async () => {
    groupService.addUsersToGroup.mockRejectedValue(new Error('userIds required'));
    const res = await app.inject({
      method: 'POST',
      url: '/g1/members',
      payload: { userIds: [] },
    });
    expect(res.statusCode).toBe(400);
  });

  it('POST /:groupId/members returns 409 for already member', async () => {
    groupService.addUsersToGroup.mockRejectedValue({
      statusCode: 409,
      message: 'User already in group',
    });
    const res = await app.inject({
      method: 'POST',
      url: '/g1/members',
      payload: { userIds: ['u1'] },
    });
    expect(res.statusCode).toBe(409);
  });

  it('DELETE /:groupId/members/:userId returns 404 for non-existent user', async () => {
    groupService.removeUserFromGroup.mockRejectedValue({
      statusCode: 404,
      message: 'User not found',
    });
    const res = await app.inject({
      method: 'DELETE',
      url: '/g1/members/bad-user',
    });
    expect(res.statusCode).toBe(404);
  });

  it('DELETE /:groupId/members/:userId returns 409 for already removed', async () => {
    groupService.removeUserFromGroup.mockRejectedValue({
      statusCode: 409,
      message: 'User already removed',
    });
    const res = await app.inject({
      method: 'DELETE',
      url: '/g1/members/u1',
    });
    expect(res.statusCode).toBe(409);
  });

  it('handles unexpected service errors gracefully', async () => {
    groupService.getGroupsByTenantId.mockRejectedValue(new Error('Unexpected error'));
    const res = await app.inject({
      method: 'GET',
      url: '/',
    });
    expect(res.statusCode).toBeGreaterThanOrEqual(500);
  });
});
