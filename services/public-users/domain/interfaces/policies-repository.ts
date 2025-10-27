import type { Policy } from '@domain/entities/policy';

export interface IPoliciesRepository {
  getLatestPolicy(type: string, language?: string): Promise<Policy | undefined>;
  getAllPolicies(): Promise<Policy[]>;
}
