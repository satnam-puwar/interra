// @domain/interfaces/policies-repo.ts
import type { Policy } from '../entities/policy';

export interface PoliciesRepository {
  getLatestPolicy(type: string, language?: string): Promise<Policy | undefined>;
  getAllPolicies(): Promise<Policy[]>;
}
