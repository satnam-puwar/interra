import type { PoliciesTable } from "@infrastructure/database/schemas/policies-table";
import type { PoliciesRepository } from "@infrastructure/repositories/policies-repo";

export class PoliciesService {
  constructor(private readonly policiesRepo: PoliciesRepository) {}

  async getLatestPolicy(type: string, language: string = 'en'): Promise<PoliciesTable | undefined> {
    return this.policiesRepo.getLatestPolicy(type, language);
  }

  async getAllPolicies(): Promise<PoliciesTable[]> {
    return this.policiesRepo.getAllPolicies();
  }
}
