import type { UUID } from '@intterra/shared-domain/value-objects';
import { NotFoundError } from '../../errors';

export function validateIds(ids: UUID[], entities: unknown[], entityType: string): void {
  if (ids == null || ids.length === 0) {
    return;
  }

  if (entities == null) {
    throw new NotFoundError(`${entityType} entities are required for validation`);
  }

  if (ids.length !== entities.length) {
    throw new NotFoundError(`Mismatch between ${entityType} IDs count and entities count`);
  }

  const missingIds: string[] = [];
  entities.forEach((entity, index) => {
    if (entity == null) {
      missingIds.push(ids[index].attributes.value);
    }
  });

  if (missingIds.length > 0) {
    throw new NotFoundError(`${entityType} not found: ${missingIds.join(', ')}`);
  }
}
