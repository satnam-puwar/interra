import type { IEntraService, IEntraRepository, EntraCheckUserResponse } from '@domain/interfaces';
import { ConfigurationError } from '@intterra/errors';

export class EntraUserService implements IEntraService {
  private readonly entraRepo: IEntraRepository;

  constructor(entraRepo: IEntraRepository) {
    this.entraRepo = entraRepo;

    if (process.env.AZURE_TENANT_ID === undefined) {
      throw new ConfigurationError('AZURE_TENANT_ID environment variable is not set');
    }
    if (process.env.AZURE_CLIENT_ID === undefined) {
      throw new ConfigurationError('AZURE_CLIENT_ID environment variable is not set');
    }
    if (process.env.AZURE_CLIENT_SECRET === undefined) {
      throw new ConfigurationError('AZURE_CLIENT_SECRET environment variable is not set');
    }
  }

  /**
   * Check if a user exists in Microsoft Entra ID by email
   */
  async checkUserExists(email: string): Promise<EntraCheckUserResponse> {
    return await this.entraRepo.checkUserByEmail(email);
  }
}
