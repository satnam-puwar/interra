import type {
  CreatePasswordPolicyPayload,
  IPasswordPolicyService,
} from '@domain/interfaces/password-service';
import type { IPasswordRepository } from '@domain/interfaces/password-repo';
import type { IUserRepository } from '@domain/interfaces';
import type { UUID } from '@intterra/shared-domain/value-objects';
import type { PasswordPolicy } from '@domain/entities/password-policy';
import { BadValueError, UnauthorizedError } from '@intterra/errors';

export class PasswordPolicyService implements IPasswordPolicyService {
  private readonly _passwordPolicyRepo: IPasswordRepository;
  private readonly _userRepo: IUserRepository;
  constructor(passwordPolicyRepo: IPasswordRepository, userRepo: IUserRepository) {
    this._passwordPolicyRepo = passwordPolicyRepo;
    this._userRepo = userRepo;
  }

  private async validateUserAndRole(userId: UUID, tenantId: UUID): Promise<boolean> {
    const userDetails = await this._userRepo.getById(userId);
    if (
      !userDetails ||
      tenantId.attributes.value !== userDetails.attributes.tenantId.attributes.value
    )
      return false;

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
    console.log(payload);
    if (payload.maxLength && payload.maxLength < payload.minLength)
      throw new BadValueError('Password maximum length should be more than minimum length');

    if (
      payload.enforceHistory &&
      (payload.historyCount === undefined ||
        payload.historyCount === null ||
        payload.historyCount <= 1)
    )
      throw new BadValueError(
        'Password history count should be more than 0 if it is enforced to store',
      );

    if (
      payload.enableMaxAge &&
      (payload.maxAgeDays === undefined || payload.maxAgeDays === null || payload.maxAgeDays <= 1)
    )
      throw new BadValueError(
        'Maximum validity days of a password has to be more than 0 days if it is enabled',
      );

    if (
      payload.enableMinAge &&
      (payload.minAgeDays === undefined || payload.minAgeDays === null || payload.minAgeDays <= 1)
    )
      throw new BadValueError(
        'Minimum validity days of a password has to be more than 0 days if it is enabled',
      );

    if (
      payload.maxAgeDays !== undefined &&
      payload.maxAgeDays !== null &&
      payload.minAgeDays !== undefined &&
      payload.minAgeDays !== null &&
      payload.minAgeDays > payload.maxAgeDays
    )
      throw new BadValueError(
        'Maximum validity days of a password has to be more than Minimum validity days if it is enabled',
      );

    payload.tenantId = tenantId.attributes.value;
    payload.maxLength = payload.maxLength ?? payload.minLength;
    const result = await this._passwordPolicyRepo.save(payload, userId);
    return result;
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
