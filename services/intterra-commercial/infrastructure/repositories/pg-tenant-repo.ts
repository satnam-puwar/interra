import type { Kysely } from 'kysely';
import type { AddTenantRequest, ITenantRepository } from '@domain/interfaces/tenant-repo';
import type { TenantAttributes } from '@domain/entities/tenant';
import { Tenant } from '@domain/entities/tenant';
import type { IntterraCommercialDB } from '../database/database';
import { NotFoundError } from '@intterra/errors';
import { UUID } from '@intterra/shared-domain/value-objects';

export class PgTenantRepo implements ITenantRepository {
  private readonly _client: Kysely<IntterraCommercialDB>;

  constructor(client: Kysely<IntterraCommercialDB>) {
    this._client = client;
  }

  async add(req: AddTenantRequest): Promise<Tenant> {
    const inserted = await this._client
      .insertInto('identity.tenants')
      .values({
        name: req.name,
        contactEmail: req.contactEmail,
        contactNumber: req.contactNumber,
        address: req.address,
        isActive: req.isActive ?? true,
        createdBy: req.createdBy.attributes.value,
      })
      .returningAll()
      .executeTakeFirstOrThrow();

    return new Tenant(
      {
        name: inserted.name,
        contactEmail: inserted.contactEmail,
        address: inserted.address,
        contactNumber: inserted.contactNumber,
        isActive: inserted.isActive,
      },
      {
        id: new UUID(inserted.id),
        createdAt: inserted.createdAt,
        updatedAt: inserted.updatedAt,
        createdBy: new UUID(inserted.createdBy)
      }
    );
  }

  async getByName(name: string): Promise<Tenant | null> {
    const tenant = await this._client
      .selectFrom('identity.tenants')
      .where('name', '=', name)
      .selectAll()
      .executeTakeFirst();

    return tenant ? new Tenant(
      {
        name: tenant.name,
        contactEmail: tenant.contactEmail,
        address: tenant.address,
        contactNumber: tenant.contactNumber,
        isActive: tenant.isActive
      },
      {
        id: new UUID(tenant.id),
        createdAt: tenant.createdAt,
        updatedAt: tenant.updatedAt,
        createdBy: new UUID(tenant.createdBy)
      }
    ) : null;
  }

  async getById(id: UUID): Promise<Tenant | null> {
    const tenant = await this._client
      .selectFrom('identity.tenants')
      .where('id', '=', id.attributes.value)
      .selectAll()
      .executeTakeFirst();

    return tenant ? new Tenant(
      {
        name: tenant.name,
        contactEmail: tenant.contactEmail,
        address: tenant.address,
        contactNumber: tenant.contactNumber,
        isActive: tenant.isActive,
      },
      {
        id: new UUID(tenant.id),
        createdAt: tenant.createdAt,
        updatedAt: tenant.updatedAt,
        createdBy: new UUID(tenant.createdBy)
      }
    ) : null;
  }

  async update(id: UUID, updates: Partial<TenantAttributes>): Promise<Tenant> {
    const updated = await this._client
      .updateTable('identity.tenants')
      .set(updates)
      .where('id', '=', id.attributes.value)
      .returningAll()
      .executeTakeFirstOrThrow()
      .catch((error: unknown) => {
        if (!(error instanceof Error)) throw new Error('Failed to update tenant for unknown reason');
        if (error.message === 'no result') throw new NotFoundError(`Tenant with ID ${id.attributes.value} not found`);
        throw new Error(`Failed to update tenant`, { cause: error });
      });

    return new Tenant(
      {
        name: updated.name,
        contactEmail: updated.contactEmail,
        address: updated.address,
        contactNumber: updated.contactNumber,
        isActive: updated.isActive,
      },
      {
        id: new UUID(updated.id),
        createdAt: updated.createdAt,
        updatedAt: updated.updatedAt,
        createdBy: new UUID(updated.createdBy)
      }
    );
  }

  async enableModuleForTenant(input: {
    tenantId: UUID;
    moduleId: UUID;
    enabledBy: string | null;
  }): Promise<void> {
    await this._client
      .insertInto('identity.tenant_modules') // assuming table is camelCase due to CamelCasePlugin
      .values({
        tenantId: input.tenantId.attributes.value,
        moduleId: input.moduleId.attributes.value,
        isActive: true, // assuming this is the correct column name
        createdBy: input.enabledBy ?? '',
        updatedBy: input.enabledBy ?? '',
      })
      .execute();
  }

  async getTenantModules(id: UUID): Promise<
    Array<{
      id: UUID;
      name: string;
      description: string | null;
      isActive: boolean;
    }>
  > {
    const modules = await this._client
      .selectFrom('identity.tenant_modules')
      .innerJoin('identity.modules', 'identity.tenant_modules.moduleId', 'identity.modules.id')
      .select([
        'identity.modules.id as id',
        'identity.modules.name',
        'identity.modules.description',
        'identity.tenant_modules.isActive'
      ])
      .where('identity.tenant_modules.tenantId', '=', id.attributes.value)
      .execute();

    return modules.map((module) => ({ ...module, id: new UUID(module.id) }));
  }

  async setTenantModuleStatus(tenantId: UUID, moduleId: UUID, status: boolean): Promise<void> {
    await this._client
      .updateTable('identity.tenant_modules')
      .set({ isActive: status })
      .where('tenantId', '=', tenantId.attributes.value)
      .where('moduleId', '=', moduleId.attributes.value)
      .execute();
  }

  async searchTenantsWithModules(searchText: string): Promise<
    Array<{
      id: UUID;
      name: string;
      modules: Array<{
        id: UUID;
        name: string;
        description: string | null;
        isActive: boolean;
      }>
    }>
  > {
    const rows = await this._client
      .selectFrom('identity.tenants')
      .leftJoin('identity.tenant_modules', 'identity.tenants.id', 'identity.tenant_modules.tenantId')
      .leftJoin('identity.modules', 'identity.tenant_modules.moduleId', 'identity.modules.id')
      .select([
        'identity.tenants.id as tenantId',
        'identity.tenants.name as tenantName',
        'identity.modules.id as moduleId',
        'identity.modules.name as moduleName',
        'identity.modules.description',
        'identity.tenant_modules.isActive',
      ])
      .where((eb) =>
        eb.or([
          eb('identity.tenants.name', 'ilike', `%${searchText}%`),
          eb('identity.tenants.contactEmail', 'ilike', `%${searchText}%`)
        ])
      )
      .execute();

    const grouped = new Map<string, {
      id: UUID;
      name: string;
      modules: Array<{
        id: UUID;
        name: string;
        description: string | null;
        isActive: boolean;
      }>
    }>();

    for (const row of rows) {
      if (!grouped.has(row.tenantId)) {
        grouped.set(row.tenantId, {
          id: new UUID(row.tenantId),
          name: row.tenantName,
          modules: [],
        });
      }

      if (row.moduleId !== null && row.moduleId !== undefined && row.moduleId !== '') {
        grouped.get(row.tenantId)!.modules.push({
          id: new UUID(row.moduleId),
          name: row.moduleName ?? '',
          description: row.description,
          isActive: row.isActive ?? false,
        });
      }
    }

    return Array.from(grouped.values());
  }
}
