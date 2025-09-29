import { describe, it, expect, vi, beforeEach } from 'vitest';
import fastifyDI from 'fastify';
import staffRoutes from './staff';
import { UUID } from '@intterra/shared-domain/value-objects';

// Minimal mock for getAuthenticatedUser
vi.mock('@intterra/http', () => ({
  getAuthenticatedUser: (): any => ({
    userId: new UUID(),
  }),
  errorResponseSchemas: { 400: {}, 404: {}, 409: {} },
  createEntitySchema: (x: any): any => x,
}));

describe('POST /staff/:userId/tenant', () => {
  const staffService = {
    createStaff: vi.fn(),
    assignTenants: vi.fn().mockResolvedValue(undefined),
  } as any;
  const entraUserService = { checkUserExists: vi.fn() } as any;

  let app: any;
  beforeEach(async () => {
    app = fastifyDI();
    (app as any).diContainer = { staffService, entraUserService };
    await app.register(staffRoutes, { prefix: '/staff' });
  });

  it('assigns tenants to staff', async () => {
    const userId = new UUID();
    const t1 = new UUID();
    const t2 = new UUID();

    const res = await app.inject({
      method: 'POST',
      url: `/staff/${userId.attributes.value}/tenant`,
      payload: { tenantIds: [t1.attributes.value, t2.attributes.value] },
    });
    expect(res.statusCode).toBe(200);
    expect(staffService.assignTenants).toHaveBeenCalled();
  });
});
