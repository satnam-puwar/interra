import type { Kysely } from 'kysely';
import type { ITenantRepository } from '@domain/interfaces/tenant-repo';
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

  async add(attrs: TenantAttributes): Promise<Tenant> {
    const inserted = await this._client
      .insertInto('identity.tenants')
      .values({
        name: attrs.name,
        contactEmail: attrs.contactEmail,
        contactNumber: attrs.contactNumber,
        address: attrs.address,
        isActive: attrs.isActive ?? true,
        createdBy: attrs.createdBy
      })
      .returningAll()
      .executeTakeFirstOrThrow();

    return PgTenantRepo.mapToEntity(inserted);
  }

  async getByName(name: string): Promise<Tenant | null> {
    const tenant = await this._client
      .selectFrom('identity.tenants')
      .where('name', '=', name)
      .selectAll()
      .executeTakeFirst();

    return tenant ? PgTenantRepo.mapToEntity(tenant) : null;
  }

  async getById(id: UUID): Promise<Tenant | null> {
    const tenant = await this._client
      .selectFrom('identity.tenants')
      .where('id', '=', id.attributes.value)
      .selectAll()
      .executeTakeFirst();

    return tenant ? PgTenantRepo.mapToEntity(tenant) : null;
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

    return PgTenantRepo.mapToEntity(updated);
  }

  async enableModuleForTenant(input: {
    tenantId: UUID;
    moduleId: UUID;
    enabledBy: string | null;
  }): Promise<void> {
    await this._client
      .insertInto('identity.tenant_module_mapping') // assuming table is camelCase due to CamelCasePlugin
      .values({
        tenantId: input.tenantId.attributes.value,
        moduleId: input.moduleId.attributes.value,
        enableBy: input.enabledBy,
      })
      .execute();
  }

  async getTenantModules(id: UUID): Promise<
    Array<{
      id: UUID;
      name: string;
      description: string | null;
      isCoreModule: boolean;
      isActive: boolean;
    }>
  > {
    const modules = await this._client
      .selectFrom('identity.tenant_module_mapping')
      .innerJoin('identity.modules', 'identity.tenant_module_mapping.moduleId', 'identity.modules.id')
      .select([
        'identity.modules.id as id',
        'identity.modules.name',
        'identity.modules.description',
        'identity.modules.isCoreModule',
        'identity.tenant_module_mapping.isActive',
      ])
      .where('identity.tenant_module_mapping.tenantId', '=', id.attributes.value)
      .execute();

    return modules.map((module) => ({ ...module, id: new UUID(module.id) }));
  }

  async activeModuleById(
    tenantId: UUID,
    moduleId: UUID,
    isActive: boolean
  ): Promise<void> {
    await this._client
      .updateTable('identity.tenant_module_mapping')
      .set({
        isActive: isActive,
      })
      .where('tenantId', '=', tenantId.attributes.value)
      .where('moduleId', '=', moduleId.attributes.value)
      .execute();
  }

  async deactivateModuleById(
    tenantId: UUID,
    moduleId: UUID,
    isActive: boolean
  ): Promise<void> {

    await this._client
      .updateTable('identity.tenant_module_mapping')
      .set({
        isActive: isActive,
      })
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
        isCoreModule: boolean;
        isActive: boolean;
      }>
    }>
  > {
    const rows = await this._client
      .selectFrom('identity.tenants')
      .leftJoin('identity.tenant_module_mapping', 'identity.tenants.id', 'identity.tenant_module_mapping.tenantId')
      .leftJoin('identity.modules', 'identity.tenant_module_mapping.moduleId', 'identity.modules.id')
      .select([
        'identity.tenants.id as tenantId',
        'identity.tenants.name as tenantName',
        'identity.modules.id as moduleId',
        'identity.modules.name as moduleName',
        'identity.modules.description',
        'identity.modules.isCoreModule',
        'identity.tenant_module_mapping.isActive',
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
        isCoreModule: boolean;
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
          isCoreModule: row.isCoreModule ?? false,
          isActive: row.isActive ?? false,
        });
      }
    }

    return Array.from(grouped.values());
  }


  private static mapToEntity(row: any): Tenant {
    return new Tenant(
      {
        name: row.name,
        contactEmail: row.contactEmail,
        address: row.address,
        contactNumber: row.contactNumber,
        isActive: row.isActive,
        createdBy: row.createdBy,
      },
      new UUID(row.id),
      row.createdAt,
      row.updatedAt,
    );
  }
}
