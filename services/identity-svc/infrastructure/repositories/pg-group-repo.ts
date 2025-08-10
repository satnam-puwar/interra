import type { Kysely } from "kysely";
import type { IGroupRepository } from "@domain/interfaces/group-repo";
import { Group } from "@domain/entities/group";
import type { IdentityDatabase } from "@infrastructure/database/database";
import { UUID } from "@intterra/shared-domain/value-objects";

function reconstructGroup(groupData: {
  id: string;
  name: string;
  description: string | null;
  tenantId: string;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
  createdBy: string;
  updatedBy: string;
}): Group {
  return new Group(
    {
      name: groupData.name,
      description: groupData.description,
      tenantId: new UUID(groupData.tenantId),
      isActive: groupData.isActive,
    },
    {
      id: new UUID(groupData.id),
      createdAt: groupData.createdAt,
      updatedAt: groupData.updatedAt,
      createdBy: new UUID(groupData.createdBy),
      updatedBy: new UUID(groupData.updatedBy),
    }
  );
}

export class PgGroupRepo implements IGroupRepository {
  private readonly _client: Kysely<IdentityDatabase>;
  constructor(client: Kysely<IdentityDatabase>) {
    this._client = client;
  }

  async save(group: Group):Promise<Group> {

    const existingGroup = await this._client
      .selectFrom('identity.groups')
      .where('id', '=', group.id.attributes.value)
      .selectAll()
      .executeTakeFirst();

    if (existingGroup) {
      // UPDATE existing group
      const updated = await this._client
        .updateTable('identity.groups')
        .set({
          name: group.attributes.name,
          description: group.attributes.description,
          tenantId: group.attributes.tenantId.attributes.value,
          isActive: group.attributes.isActive,
          updatedBy: group.updatedBy.attributes.value,
          updatedAt: new Date(),
        })
        .where('id', '=', group.id.attributes.value)
        .returningAll()
        .executeTakeFirstOrThrow();

      return reconstructGroup(updated);
    } else {
      // INSERT new group
      const inserted = await this._client
        .insertInto('identity.groups')
        .values({
          id: group.id.attributes.value,
          name: group.attributes.name,
          description: group.attributes.description,
          tenantId: group.attributes.tenantId.attributes.value,
          isActive: group.attributes.isActive,
          createdBy: group.createdBy.attributes.value,
          createdAt: new Date(),
          updatedBy: group.updatedBy.attributes.value,
          updatedAt: new Date(),
        })
        .returningAll()
        .executeTakeFirstOrThrow();
      return reconstructGroup(inserted);
    }
  }

  async getByName(name: string, tenantId: UUID): Promise<Group | null> {
    const group = await this._client
      .selectFrom('identity.groups')
      .where('name', '=', name)
      .where('tenantId', '=', tenantId.attributes.value)
      .selectAll()
      .executeTakeFirst();

    return group ? reconstructGroup(group) : null;
  }

  async getById(id: UUID): Promise<Group | null> {
    const group = await this._client
      .selectFrom('identity.groups')
      .where('id', '=', id.attributes.value)
      .selectAll()
      .executeTakeFirst();

    return group ? reconstructGroup(group) : null;
  }

  async getAllByTenantId(tenantId: UUID): Promise<Group[]> {
    const groups = await this._client
      .selectFrom('identity.groups')
      .where('tenantId', '=', tenantId.attributes.value)
      .where('isActive', '=', true)
      .selectAll()
      .execute();
    return groups.map(reconstructGroup);
  }
}





// function mapData(data:{
//   id: string;
//   name: string;
//   description: string | null;
//   tenantId: string;
//   isActive: boolean;
//   createdAt: Date;
//   updatedAt: Date;
//   createdBy: string;
//   updatedBy: string;
// }): Group {
//   return new Group(
//     {
//       name: data.name,
//       description: data.description,
//       tenantId: new UUID(data.tenantId),
//       isActive: data.isActive,
//     },
//     {
//       id: new UUID(data.id),
//       createdAt: data.createdAt,
//       updatedAt: data.updatedAt,
//       createdBy: new UUID(data.createdBy),
//       updatedBy: new UUID(data.updatedBy),
//     }
//   );
// }