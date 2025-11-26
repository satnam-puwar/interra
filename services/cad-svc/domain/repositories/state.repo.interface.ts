import type { UUID } from '@intterra/shared-domain/value-objects';

export interface IStateRepository {
  stateExists(stateId: UUID): Promise<boolean>;
}
