import type { Kysely } from "kysely";
import type { AddGroupRequest, IGroupRepository } from "@domain/interfaces/group-repo";
import { Group } from "@domain/entities/group";
import type { IdentityDatabase } from "@infrastructure/database/database";
import { UUID } from "@intterra/shared-domain/value-objects";


export class PgGroupRepo implements IGroupRepository {
  private readonly _client: Kysely<IdentityDatabase>;
  constructor(client: Kysely<IdentityDatabase>) {
    this._client = client;
  }

  async add(attrs:AddGroupRequest):Promise<Group> {
    const insertData = await this._client
      .insertInto('identity.groups')
      .values({
        name: attrs.name,
        description: attrs.description,
        tenantId: attrs.tenantId.attributes.value,
        isActive: attrs.isActive ?? true,
        createdBy: attrs.createdBy.attributes.value,
        updatedBy: attrs.createdBy.attributes.value,

      })
      .returningAll()
      .executeTakeFirstOrThrow();

    return mapData(insertData);
  }

  async getByName(name: string, tenantId: UUID): Promise<Group | null> {
    const group = await this._client
      .selectFrom('identity.groups')
      .where('name', '=', name)
      .where('tenantId', '=', tenantId.attributes.value)
      .selectAll()
      .executeTakeFirst();

    return group ? mapData(group) : null;
  }

}



function mapData(data:{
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
      name: data.name,
      description: data.description,
      tenantId: new UUID(data.tenantId),
      isActive: data.isActive,
    },
    {
      id: new UUID(data.id),
      createdAt: data.createdAt,
      updatedAt: data.updatedAt,
      createdBy: new UUID(data.createdBy),
    }
  );
}