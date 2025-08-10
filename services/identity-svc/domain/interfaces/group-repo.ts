import type { Group } from '@domain/entities/group';
import type { UUID } from '@intterra/shared-domain/value-objects';




export interface IGroupRepository {
  save(group:Group):Promise<Group>;
  getByName(name: string, tenantId: UUID): Promise<Group | null>;
  getById(id: UUID): Promise<Group | null>;
  getAllByTenantId(tenantId: UUID): Promise<Group[]>
}