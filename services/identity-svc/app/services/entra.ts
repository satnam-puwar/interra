import type { IEntraService, IEntraRepository, EntraCheckUserResponse } from '@domain/interfaces';

export class EntraUserService implements IEntraService {
  private readonly entraRepo: IEntraRepository;

  constructor(entraRepo: IEntraRepository) {
    this.entraRepo = entraRepo;
  }

  /**
   * Check if a user exists in Fusion Auth by email
   */
  async checkUserExists(email: string): Promise<EntraCheckUserResponse> {
    return await this.entraRepo.checkUserByEmail(email);
  }
}
