import type { Kysely } from 'kysely';
import type { ITenantRepository } from '@domain/interfaces/tenant-repo';
import { Tenant } from '@domain/entities/tenant';
import type { IntterraCommercialDB } from '../database/database';
import { CommonError } from '@intterra/errors';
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
        tenantName: attrs.tenantName,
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

  async getByTenantName(tenantName: string): Promise<Tenant | null> {
    const tenant = await this._client
      .selectFrom('tenant')
      .selectAll()
      .where('tenantName', '=', tenantName)
      .executeTakeFirst();

    return tenant ? PgTenantRepo.mapToEntity(tenant) : null;
  }

  async getById(id: string): Promise<Tenant | null> {
    const tenant = await this._client
      .selectFrom('tenant')
      .selectAll()
      .where('id', '=', id)
      .executeTakeFirst();

    return tenant ? PgTenantRepo.mapToEntity(tenant) : null;
  }

  async updateById(id: string, updates: Partial<Tenant['attributes']>): Promise<Tenant> {
    const updated = await this._client
      .updateTable('tenant')
      .set({
        ...updates,
        updatedAt: new Date(),
      })
      .where('id', '=', id)
      .returningAll()
      .executeTakeFirst()
      .catch((err: unknown) => {
        if (err instanceof Error && err.message.includes('no result')) {
          throw new CommonError(` Not found`, 404);
        }
        throw err;
      });

    if (!updated) {
      throw new CommonError(` Not found`, 404);
    }

    return PgTenantRepo.mapToEntity(updated);
  }

  async enableModuleForTenant(input: {
    tenantId: UUID;
    moduleId: string;
    enabledBy: string | null;
  }): Promise<void> {
    await this._client
      .insertInto('tenant_module_mapping') // assuming table is camelCase due to CamelCasePlugin
      .values({
        tenantId: input.tenantId.attributes.value,
        moduleId: input.moduleId,
        enableBy: input.enabledBy,
      })
      .execute();
  }

  async getModulesForTenant(tenantId: string): Promise<
    Array<{
      id: string;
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
      .where('tenant_module_mapping.tenantId', '=', tenantId)
      .execute();


    return modules;
  }

  async activeModuleById(
    tenantId : string,
    moduleId: string,
    isActive: boolean
  ): Promise<void> {
    await this._client
      .updateTable('tenant_module_mapping')
      .set({
        isActive: isActive,
      })
      .where('tenantId', '=', tenantId)
      .where('moduleId', '=', moduleId)
      .execute();
  }

  async deactivateModuleById(
    tenantId : string,
    moduleId: string,
    isActive: boolean
  ): Promise<void> {

    await this._client
      .updateTable('tenant_module_mapping')
      .set({
        isActive: isActive,
      })
      .where('tenantId', '=', tenantId)
      .where('moduleId', '=', moduleId)
      .execute();
  }

  async searchTenantsWithModules(searchText: string): Promise<
    Array<{
      tenantId: string;
      tenantName: string;
      modules: Array<{
        moduleId: string;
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
        'tenant.tenantName',
        'module.id as moduleId',
        'module.name',
        'module.description',
        'module.isCoreModule',
        'tenant_module_mapping.isActive',
      ])
      .where((eb) =>
        eb.or([
          eb('tenant.tenantName', 'ilike', `%${searchText}%`),
          eb('tenant.contactEmail', 'ilike', `%${searchText}%`)
        ])
      )
      .execute();

    const grouped = new Map<string, {
      tenantId: string;
      tenantName: string;
      modules: Array<{
        moduleId: string;
        name: string;
        description: string | null;
        isCoreModule: boolean;
        isActive: boolean;
      }>
    }>();

    for (const row of rows) {
      if (!grouped.has(row.tenantId)) {
        grouped.set(row.tenantId, {
          tenantId: row.tenantId,
          tenantName: row.tenantName,
          modules: [],
        });
      }

      if (row.moduleId !== null && row.moduleId !== undefined && row.moduleId !== '') {
        grouped.get(row.tenantId)!.modules.push({
          moduleId: row.moduleId,
          name: row.name ?? '',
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
        tenantName: row.tenantName,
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
