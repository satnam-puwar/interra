import type { IModuleRepo } from '@domain/interfaces/module-repo';
import { Module } from '@domain/entities';
import type { Kysely } from 'kysely';
import type { IdentityDatabase } from '@infrastructure/database/database';
import { UUID } from '@intterra/shared-domain/value-objects';

export class PgModuleRepo implements IModuleRepo {
  private readonly _client: Kysely<IdentityDatabase>;
  constructor(client: Kysely<IdentityDatabase>) {
    this._client = client;
  }

  async getAllModules(): Promise<Module[]> {
    const modules = await this._client.selectFrom('identity.modules').selectAll().execute();
    return modules.map(reconstructModule);
  }

  async getModuleById(id: string): Promise<Module | null> {
    // Handle null, undefined, or empty strings
    if (!id || typeof id !== 'string' || id.trim() === '') {
      return null;
    }

    try {
      const module = await this._client
        .selectFrom('identity.modules')
        .where('id', '=', id)
        .selectAll()
        .executeTakeFirst();
      return module ? reconstructModule(module) : null;
    } catch (error) {
      // Handle PostgreSQL UUID format errors
      if (error instanceof Error && error.message.includes('invalid input syntax for type uuid')) {
        return null;
      }
      throw error;
    }
  }
}

function reconstructModule(moduleData: {
  id: string;
  name: string;
  description: string | null;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
  createdBy: string;
  updatedBy: string;
}): Module {
  return new Module(
    {
      name: moduleData.name,
      description: moduleData.description ?? null,
      isActive: moduleData.isActive,
    },
    {
      id: new UUID(moduleData.id),
      createdAt: moduleData.createdAt,
      updatedAt: moduleData.updatedAt,
      createdBy: new UUID(moduleData.createdBy),
      updatedBy: new UUID(moduleData.updatedBy),
    },
  );
}
