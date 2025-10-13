import type { County } from '@domain/entities';

export interface ICountyRepository {
  getAll(): Promise<County[]>;
}
