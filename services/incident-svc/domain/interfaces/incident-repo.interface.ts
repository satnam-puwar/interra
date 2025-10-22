import type { Incident } from '@domain/entities';

export interface IIncidentRepository {
  save(incident: Incident): Promise<Incident>;
}
