import type { Kysely } from 'kysely';
import type { ITenantRepository } from '@domain/interfaces/tenant-repo';
import { Tenant } from '@domain/entities/tenant';
import type { IntterraCommercialDB } from '../database/database';
import { NotFoundError } from '@intterra/errors';
import { UUID } from '@intterra/shared-domain/value-objects';

export class PgTenantRepo implements ITenantRepository {
  private readonly _client: Kysely<IntterraCommercialDB>;

  constructor(client: Kysely<IntterraCommercialDB>) {
    this._client = client;
  }

  async add(attrs: Tenant['attributes']): Promise<Tenant> {
    const inserted = await this._client
      .insertInto('tenant')
      .values({
        name: attrs.name,
        contactEmail: attrs.contactEmail,
        address: attrs.address,
        phoneNumber: attrs.phoneNumber,
        defaultRegion: attrs.defaultRegion,
        storageLocation: attrs.storageLocation,
        isActive: attrs.isActive ?? true,
        createdBy: attrs.createdBy
      })
      .returningAll()
      .executeTakeFirstOrThrow();

    return PgTenantRepo.mapToEntity(inserted);
  }

  async getByName(name: string): Promise<Tenant | null> {
    const tenant = await this._client
      .selectFrom('tenant')
      .where('name', '=', name)
      .selectAll()
      .executeTakeFirst();

    return tenant ? PgTenantRepo.mapToEntity(tenant) : null;
  }

  async getById(id: UUID): Promise<Tenant | null> {
    const tenant = await this._client
      .selectFrom('tenant')
      .where('id', '=', id.attributes.value)
      .selectAll()
      .executeTakeFirst();

    return tenant ? PgTenantRepo.mapToEntity(tenant) : null;
  }

  async update(id: UUID, updates: Partial<Tenant['attributes']>): Promise<Tenant> {
    const updated = await this._client
      .updateTable('tenant')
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
      .insertInto('tenant_module_mapping') // assuming table is camelCase due to CamelCasePlugin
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
      .selectFrom('tenant_module_mapping')
      .innerJoin('module', 'tenant_module_mapping.moduleId', 'module.id')
      .select([
        'module.id as id',
        'module.name',
        'module.description',
        'module.isCoreModule',
        'tenant_module_mapping.isActive',
      ])
      .where('tenant_module_mapping.tenantId', '=', id.attributes.value)
      .execute();

    return modules.map((module) => ({ ...module, id: new UUID(module.id) }));
  }

  async activeModuleById(
    tenantId: UUID,
    moduleId: UUID,
    isActive: boolean
  ): Promise<void> {
    await this._client
      .updateTable('tenant_module_mapping')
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
      .updateTable('tenant_module_mapping')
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
      .selectFrom('tenant')
      .leftJoin('tenant_module_mapping', 'tenant.id', 'tenant_module_mapping.tenantId')
      .leftJoin('module', 'tenant_module_mapping.moduleId', 'module.id')
      .select([
        'tenant.id as tenantId',
        'tenant.name as tenantName',
        'module.id as moduleId',
        'module.name as moduleName',
        'module.description',
        'module.isCoreModule',
        'tenant_module_mapping.isActive',
      ])
      .where((eb) =>
        eb.or([
          eb('tenant.name', 'ilike', `%${searchText}%`),
          eb('tenant.contactEmail', 'ilike', `%${searchText}%`)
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
        phoneNumber: row.phoneNumber,
        defaultRegion: row.defaultRegion,
        storageLocation: row.storageLocation,
        isActive: row.isActive,
        createdBy: row.createdBy,
      },
      new UUID(row.id),
      row.createdAt,
      row.updatedAt,
    );
  }
}
