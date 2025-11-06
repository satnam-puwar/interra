// @domain/interfaces/policies-repo.ts
import type { Policy } from '../entities/policy';

export interface IPoliciesRepository {
  getLatestPolicy(type: string, language?: string): Promise<Policy | undefined>;
  getAllPolicies(): Promise<Policy[]>;
}
