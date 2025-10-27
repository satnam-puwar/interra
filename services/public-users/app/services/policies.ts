import type { IPoliciesRepository } from '@domain/interfaces/policies-repository';
import type { Policy } from '@domain/entities/policy';

export class PoliciesService {
  constructor(private readonly policiesRepo: IPoliciesRepository) {}

  async getLatestPolicy(type: string, language: string = 'en'): Promise<Policy | undefined> {
    return this.policiesRepo.getLatestPolicy(type, language);
  }

  async getAllPolicies(): Promise<Policy[]> {
    return this.policiesRepo.getAllPolicies();
  }
}
