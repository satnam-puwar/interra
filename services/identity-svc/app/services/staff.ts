// application/services/user-service.ts

import { User } from '@domain/entities/user';
import type { IUserRepository } from '@domain/interfaces/user-repo';
import type { IRoleRepository } from '@domain/interfaces/role-repo';
import type { CreateStaffPayload, IStaffRepository } from '@domain/interfaces/staff-repo';
import type { ITenantService } from '@domain/interfaces/tenant-service';
// import type { IOauth2Repository } from '@domain/interfaces';
import { UUID } from '@intterra/shared-domain/value-objects';
import { NotFoundError, UniqueConstraintViolationError } from '@intterra/errors';
import type { Role } from '@domain/entities';
import type { ExternalauthConfig } from '@infrastructure/oauth2/oauth2-config';
import { getExternalauthConfig } from '@infrastructure/oauth2/oauth2-config';
import { UnauthorizedError } from '@intterra/errors';

export class StaffService {
  private readonly config: ExternalauthConfig;

  constructor(
    private readonly userRepo: IUserRepository,
    private readonly roleRepo: IRoleRepository,
    private readonly staffRepo: IStaffRepository,
    private readonly tenantService: ITenantService,
  ) {
    this.config = getExternalauthConfig();
  }

  async createStaff(payload: CreateStaffPayload): Promise<User> {
    // Check if user already exists by email
    const existingUser = await this.userRepo.getByEmail(payload.email);
    if (existingUser) {
      throw new UniqueConstraintViolationError(`User with email ${payload.email} already exists`);
    }

    // Fetch roles if roleIds are provided
    const roles: Role[] = [];
    if (payload.roleIds && payload.roleIds.length > 0) {
      const rolePromises = payload.roleIds.map(async roleId => this.roleRepo.getById(roleId));
      const roleResults = await Promise.all(rolePromises);

      // Check for missing roles
      const missingRoleIds: string[] = [];
      roleResults.forEach((role, index) => {
        if (!role) {
          missingRoleIds.push(payload.roleIds![index].attributes.value);
        } else {
          roles.push(role);
        }
      });

      if (missingRoleIds.length > 0) {
        throw new NotFoundError(`Roles not found: ${missingRoleIds.join(', ')}`);
      }
    }

    // const externalAuthUser = await this.externalAuthRepository.createAuthExternalStaff({
    //   email: payload.email,
    //   password: payload.password,
    //   firstName: payload.firstName,
    //   lastName: payload.lastName,
    // });
    const user = User.create(
      {
        authId: new UUID(payload.authId),
        tenantId: payload.tenantId,
        firstName: payload.firstName,
        middleName: payload.middleName ?? null,
        lastName: payload.lastName,
        email: payload.email,
        // Username is derived from email
        username: payload.email,
        isActive: payload.isActive,
      },
      roles,
      new UUID(payload.createdBy),
      new UUID(payload.updatedBy),
    );
    const savedUser = await this.userRepo.save(user);

    // Immediately store tenant assignments in staff_tenants
    // Support both primary tenantId and optional payload.tenantIds array
    const uniqueTenantIds: UUID[] = [];
    const seen = new Set<string>();
    const addTenant = (id: UUID): void => {
      const key = id.attributes.value;
      if (!seen.has(key)) {
        seen.add(key);
        uniqueTenantIds.push(id);
      }
    };
    // Include additional tenantIds if provided as an array
    if (Array.isArray(payload.tenantIds)) {
      for (const id of payload.tenantIds) addTenant(id);
    } else if (payload.tenantIds === 'ALL') {
      // Fetch all tenants and include them
      let page = 1;
      const limit = 500;
      let fetched = 0;
      let total = Number.POSITIVE_INFINITY;
      while (fetched < total) {
        const res = await this.tenantService.searchTenantsWithModules({
          pagination: { page, limit },
        });
        const { total: totalCount, tenants } = res.pagination.total
          ? { total: res.pagination.total, tenants: res.tenants }
          : { total: 0, tenants: res.tenants };
        total = totalCount;
        fetched += tenants.length;
        for (const t of tenants) {
          try {
            addTenant(new UUID(t.id));
          } catch {
            // ignore invalid ids
          }
        }
        if (tenants.length < limit) break;
        page += 1;
      }
    }
    await Promise.all(
      uniqueTenantIds.map(async tenantId =>
        this.staffRepo.saveStaffTenant({
          userId: savedUser.id,
          tenantId,
          isActive: true,
          createdBy: new UUID(payload.createdBy),
          updatedBy: new UUID(payload.createdBy),
        }),
      ),
    );

    // Step 3: Send magic login email using template
    // const { apiKey } = this.config;
    // if (!apiKey) {
    //   throw new Error('Externalauth API key is not configured');
    // }
    // Build headers safely; validate apiKey to avoid undefined Authorization
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    const { apiKey } = this.config;
    if (typeof apiKey !== 'string' || apiKey.trim() === '') {
      throw new UnauthorizedError('API key is not configured or is invalid');
    }
    headers.Authorization = apiKey;
    // const emailRes = await fetch(
    //   `${this.config.baseUrl}/api/email/send/${this.config.magicLoginTemplateId}`,
    //   {
    //     method: 'POST',
    //     headers,
    //     body: JSON.stringify({
    //       userIds: [payload.authId], // or recipientEmails: [payload.email] if no user yet
    //       requestData: {
    //         firstName: payload.firstName,
    //         lastName: payload.lastName,
    //       },
    //     }),
    //   },
    // );

    // if (!emailRes.ok) {
    //   const errText = await emailRes.text();
    //   throw new Error(`FusionAuth email send failed: ${emailRes.status} - ${errText}`);
    // }

    return savedUser;
  }
}
