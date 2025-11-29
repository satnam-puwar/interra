import type {
  BulkUserUploadResponseDTO,
  NormalizedUserRow,
  BulkUploadErrorDTO,
  BulkUserInput,
} from '@app/dtos/bulk-user';
import { BulkUserValidator } from '@app/validator/bulk-user-validator';
import type { IUserRepository } from '@domain/interfaces/user-repo';
import type { IRoleRepository } from '@domain/interfaces/role-repo';
import type { IGroupRepository } from '@domain/interfaces/group-repo';
import type { UUID } from '@intterra/shared-domain/value-objects';
import type { IAuthorizationService, Principal } from '@intterra/authz';
import { SERVICE_NAME } from 'service-name';
import type { IBulkUserService } from '@domain/interfaces/bulk-user.service';

export class BulkUserService implements IBulkUserService {
  constructor(
    private readonly authz: IAuthorizationService,
    private readonly userRepo: IUserRepository,
    private readonly roleRepo: IRoleRepository,
    private readonly groupRepo: IGroupRepository,
  ) {}

  /**
   * Validates the bulk user upload request (Phase 1: Validation only)
   * - Normalizes and validates payload structure
   * - Checks for duplicates within payload
   * - Checks for existing users in database
   * - Validates roles and groups exist
   */
  async validateBulkUsers(
    request: BulkUserInput[],
    tenantId: UUID,
    principal: Principal,
  ): Promise<BulkUserUploadResponseDTO> {
    // Authorization check
    await this.authz.enforceOrThrow(principal, 'user:create', {
      kind: 'user',
      tenant: tenantId,
      service: SERVICE_NAME,
      uri: `tenant/${tenantId.attributes.value}/user`,
    });

    // Step 1: Normalize and validate user data formats
    const { normalizedRows, errors: validationErrors } = BulkUserValidator.validateAndNormalize(request);

    // Step 2: Check for existing users in database (batched)
    const databaseErrors = await this.checkDatabaseDuplicates(normalizedRows, tenantId);

    // Step 3: Validate roles and groups exist (batched)
    const roleGroupErrors = await this.validateRolesAndGroups(normalizedRows, tenantId);

    // Combine all errors
    const allErrors = [...validationErrors, ...databaseErrors, ...roleGroupErrors];

    // Build response
    const response = this.buildValidationResponse(normalizedRows, allErrors);
    response.normalizedRows = normalizedRows;
    return response;
  }

  /**
   * Checks for duplicate emails and usernames in the database
   */
  private async checkDatabaseDuplicates(rows: NormalizedUserRow[], tenantId: UUID): Promise<BulkUploadErrorDTO[]> {
    const errors: BulkUploadErrorDTO[] = [];

    if (rows.length === 0) return errors;

    // Extract unique emails and usernames in a single pass
    const uniqueEmails = new Set<string>();
    const uniqueUsernames = new Set<string>();

    for (const row of rows) {
      uniqueEmails.add(row.emailLower);
      uniqueUsernames.add(row.usernameNorm);
    }

    try {
      // Batch check existing users
      const [existingUsersByEmail, existingUsersByUsername] = await Promise.all([
        this.userRepo.getByEmails([...uniqueEmails], tenantId),
        this.userRepo.getByUsernames([...uniqueUsernames], tenantId),
      ]);

      // Create lookup sets for fast checking - build in single pass
      const existingEmails = new Set<string>();
      const existingUsernames = new Set<string>();

      for (const user of existingUsersByEmail) {
        existingEmails.add(user.attributes.email.toLowerCase());
      }

      for (const user of existingUsersByUsername) {
        existingUsernames.add(user.attributes.username);
      }

      // Check each row for conflicts
      for (const row of rows) {
        const rowNumber = row.rowNumber ?? row.rowIndex;

        if (existingEmails.has(row.emailLower)) {
          errors.push({
            type: 'EMAIL_ALREADY_EXISTS',
            message: `Email already exists in tenant`,
            rowNumber,
          });
        }

        if (existingUsernames.has(row.usernameNorm)) {
          errors.push({
            type: 'USERNAME_ALREADY_EXISTS',
            message: `Username already exists in tenant`,
            rowNumber,
          });
        }
      }
    } catch (error) {
      // bubble up the error
      throw error;
    }

    return errors;
  }

  /**
   * Validates that all roles and groups exist for the tenant
   */
  private async validateRolesAndGroups(rows: NormalizedUserRow[], tenantId: UUID): Promise<BulkUploadErrorDTO[]> {
    const errors: BulkUploadErrorDTO[] = [];

    if (rows.length === 0) return errors;

    // Extract all unique role and group names in a single pass
    const allRoleNames = new Set<string>();
    const allGroupNames = new Set<string>();

    for (const row of rows) {
      for (const roleName of row.roles) {
        allRoleNames.add(roleName);
      }
      for (const groupName of row.groups) {
        allGroupNames.add(groupName);
      }
    }

    try {
      // Skip validation if no roles/groups to check
      if (allRoleNames.size === 0 && allGroupNames.size === 0) {
        return errors;
      }

      // Batch check roles and groups exist
      const [existingRoles, existingGroups] = await Promise.all([
        this.roleRepo.getRolesByNames([...allRoleNames], tenantId),
        this.groupRepo.getByNames([...allGroupNames], tenantId),
      ]);

      // Create lookup sets - build in single pass
      const existingRoleNames = new Set<string>();
      const existingGroupNames = new Set<string>();

      for (const role of existingRoles) {
        existingRoleNames.add(role.attributes.name);
      }

      for (const group of existingGroups) {
        existingGroupNames.add(group.attributes.name);
      }

      // Check each row for missing roles/groups
      for (const row of rows) {
        const rowNumber = row.rowNumber ?? row.rowIndex;

        // Check roles
        for (const roleName of row.roles) {
          if (!existingRoleNames.has(roleName)) {
            errors.push({
              type: 'ROLE_NOT_FOUND',
              message: `Role '${roleName}' not found or not accessible to tenant`,
              rowNumber,
            });
          }
        }

        // Check groups
        for (const groupName of row.groups) {
          if (!existingGroupNames.has(groupName)) {
            errors.push({
              type: 'GROUP_NOT_FOUND',
              message: `Group '${groupName}' not found in tenant`,
              rowNumber,
            });
          }
        }
      }
    } catch (error) {
      throw error;
    }

    return errors;
  }

  /**
   * Builds a validation-only response
   */
  // eslint-disable-next-line @typescript-eslint/class-methods-use-this
  private buildValidationResponse(rows: NormalizedUserRow[], errors: BulkUploadErrorDTO[]): BulkUserUploadResponseDTO {
    const totalProcessed = rows.length;
    const errorRowNumbers = new Set(errors.map(e => e.rowNumber).filter(Boolean));
    const successCount = totalProcessed - errorRowNumbers.size;
    const errorCount = errorRowNumbers.size;

    // Build results array (optional at validation stage)
    const results = rows.map(row => ({
      success: !errorRowNumbers.has(row.rowNumber ?? row.rowIndex),
      rowNumber: row.rowNumber ?? row.rowIndex,
      // user and error will be populated during actual creation
    }));

    return {
      totalProcessed,
      successCount,
      errorCount,
      results,
      errors,
    };
  }
}
