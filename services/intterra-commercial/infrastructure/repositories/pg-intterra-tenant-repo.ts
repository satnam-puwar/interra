import type { Kysely } from 'kysely';

import type { IntterraTenantRepository } from '@domain/interfaces/intterra-tenant-repo';
import type { IntterraTenantAttributes } from '@domain/entities/intterra-tenant';
import { IntterraTenant } from '@domain/entities/intterra-tenant';
import type { IntterraCommercialDB } from '../database/database';
import { NotFoundError } from '../../../../lib/errors';

export class PgIntterraTenantRepo implements IntterraTenantRepository {
  private readonly _client: Kysely<IntterraCommercialDB>;

  constructor(client: Kysely<IntterraCommercialDB>) {
    this._client = client;
  }

  async add(attrs: Omit<IntterraTenantAttributes, 'tenantId' | 'active'>): Promise<IntterraTenant> {
    const insertedTenant = await this._client
      .insertInto('tenant') // Assuming your table name is 'tenant'
      .values({
        name: attrs.name,
        description: attrs.description,
        domain: attrs.domain,
        adminEmail: attrs.adminEmail,
        phone: attrs.phone,
        address: attrs.address,
        active: true, // hardcoded, since it's omitted in the input
        createdByAdmin: attrs.createdByAdmin,
        configurationSettings: attrs.configurationSettings ?? {},
      })
      .returningAll()
      .executeTakeFirstOrThrow();

    return PgIntterraTenantRepo.mapToEntity(insertedTenant);
  }

  async getById(tenantId: string): Promise<IntterraTenant> {
    const tenant = await this._client
      .selectFrom('tenant')
      .selectAll()
      .where('tenantId', '=', tenantId)
      .executeTakeFirst();

    if (!tenant) {
      throw new NotFoundError(`Tenant with ID ${tenantId} not found`);
    }

    return PgIntterraTenantRepo.mapToEntity(tenant);
  }

  async getByName(name: string): Promise<IntterraTenant | null> {
    const tenant = await this._client
      .selectFrom('tenant')
      .selectAll()
      .where('name', '=', name)
      .executeTakeFirst();

    return tenant ? PgIntterraTenantRepo.mapToEntity(tenant) : null;
  }

  async updateByTenantId(tenantId: string, updates: Partial<IntterraTenantAttributes>): Promise<IntterraTenant> {
    const updated = await this._client
      .updateTable('tenant')
      .set({
        ...(updates.name !== undefined && { name: updates.name }),
        ...(updates.description !== undefined && { description: updates.description }),
        ...(updates.domain !== undefined && { domain: updates.domain }),
        ...(updates.adminEmail !== undefined && { domain: updates.adminEmail }),
        ...(updates.phone !== undefined && { domain: updates.phone }),
        ...(updates.address !== undefined && { domain: updates.address }),
        ...(updates.active !== undefined && { active: updates.active }),
        ...(updates.configurationSettings !== undefined && { configurationSettings: updates.configurationSettings }),
        ...(updates.createdByAdmin !== undefined && { createdByAdmin: updates.createdByAdmin }),
        updatedAt: new Date(),
      })
      .where('tenantId', '=', tenantId)
      .returningAll()
      .executeTakeFirstOrThrow()
      .catch((err: unknown) => {
        if (err instanceof Error && err.message === 'no result') {
          throw new NotFoundError(`Tenant with ID ${tenantId} not found`);
        }
        throw new Error('Failed to update tenant', { cause: err });
      });

    return PgIntterraTenantRepo.mapToEntity(updated);
  }

  async enableModuleForTenant(input: {
    tenantId: string;
    moduleId: string;
    enabledBy: string;
  }): Promise<void> {
    await this._client
      .insertInto('tenant_module')
      .values({
        tenantId: input.tenantId,
        moduleId: input.moduleId,
        enabledBy: input.enabledBy,
        configuration: {}, // or defaults
      })
      .execute();
  }

  private static mapToEntity(row: any): IntterraTenant {
    return new IntterraTenant({
      tenantId: row.tenantId,
      name: row.name,
      description: row.description,
      adminEmail: row.adminEmail,
      phone: row.phone,
      address: row.address,
      domain: row.domain,
      active: row.active,
      createdByAdmin: row.createdByAdmin,
      configurationSettings: row.configurationSettings ?? {},
    });
  }
}
