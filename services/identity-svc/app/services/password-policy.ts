import type {
  CreatePasswordPolicyPayload,
  IPasswordPolicyService,
} from '@domain/interfaces/password-service';
import type { IPasswordRepository } from '@domain/interfaces/password-repo';
import type { IUserRepository } from '@domain/interfaces';
import type { UUID } from '@intterra/shared-domain/value-objects';
import type { PasswordPolicy } from '@domain/entities/password-policy';
import { UnauthorizedError } from '@intterra/errors';

export class PasswordPolicyService implements IPasswordPolicyService {
  private readonly _passwordPolicyRepo: IPasswordRepository;
  private readonly _userRepo: IUserRepository;
  constructor(passwordPolicyRepo: IPasswordRepository, userRepo: IUserRepository) {
    this._passwordPolicyRepo = passwordPolicyRepo;
    this._userRepo = userRepo;
  }

  private async validateUserAndRole(userId: UUID, tenantId: UUID): Promise<boolean> {
    const userDetails = await this._userRepo.getById(userId);
    if (!userDetails || tenantId !== userDetails.attributes.tenantId) return false;

    // If the user is not a tenant admin then this is a unauthorized request
    const isTenentAdmin = userDetails.roles.filter(role => role.attributes.name === 'Tenant Admin');
    if (isTenentAdmin.length === 0) return false;

    return true;
  }

  async createPasswordPolicy(
    payload: CreatePasswordPolicyPayload,
    userId: UUID,
    tenantId: UUID,
  ): Promise<PasswordPolicy> {
    const isValidRequest = await this.validateUserAndRole(userId, tenantId);
    if (!isValidRequest) {
      throw new UnauthorizedError(
        'Your tenant details does not match with this password policy tenant details or you are not a tenant admin',
      );
    }
    return this._passwordPolicyRepo.save(payload, userId);
  }

  async getPasswordPoliciesByTenantId(
    tenantId: UUID,
    userId: UUID,
  ): Promise<PasswordPolicy | null> {
    const isValidRequest = await this.validateUserAndRole(userId, tenantId);
    if (!isValidRequest) {
      throw new UnauthorizedError(
        'Your tenant details does not match with this password policy tenant details or you are not a tenant admin',
      );
    }
    return this._passwordPolicyRepo.getByTenantId(tenantId);
  }
}
