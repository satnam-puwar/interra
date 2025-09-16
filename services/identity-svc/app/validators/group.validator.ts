import type { IGroupRepository } from '@domain/interfaces/group-repo';
import type { UUID } from '@intterra/shared-domain/value-objects';
import { NotFoundError } from '@intterra/errors';

export class GroupValidator {
  constructor(private readonly groupRepo: IGroupRepository) {}

  async validateGroupIds(groupIds?: UUID[]): Promise<void> {
    if (!groupIds || groupIds.length === 0) {
      return;
    }

    const groupPromises = groupIds.map(async groupId => this.groupRepo.getById(groupId));
    const groupResults = await Promise.all(groupPromises);

    const missingGroupIds: string[] = [];
    groupResults.forEach((group, index) => {
      if (!group) {
        missingGroupIds.push(groupIds[index].attributes.value);
      }
    });

    if (missingGroupIds.length > 0) {
      throw new NotFoundError(`Groups not found: ${missingGroupIds.join(', ')}`);
    }
  }
}
