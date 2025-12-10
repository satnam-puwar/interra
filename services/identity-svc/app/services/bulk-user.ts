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

    // Unique set of role and group names from the request
    const roleNames = new Set<string>();
    const groupNames = new Set<string>();

    // Collect all role and group names from the request
    for (const row of request) {
      if (row.roles) {
        for (const roleName of row.roles) {
          roleNames.add(roleName);
        }
      }
      if (row.groups) {
        for (const groupName of row.groups) {
          groupNames.add(groupName);
        }
      }
    }

    // Fetch existing roles and groups in bulk
    const [existingRoles, existingGroups] = await Promise.all([
      this.roleRepo.getRolesByNames([...roleNames], tenantId),
      this.groupRepo.getByNames([...groupNames], tenantId),
    ]);
    // Step 1: Normalize and validate user data formats (includes role/group existence checks)
    const { normalizedRows, errors: validationErrors } = BulkUserValidator.validateAndNormalize(
      request,
      existingRoles,
      existingGroups,
      tenantId,
    );

    // Check for existing user conflicts (emails/usernames) in DB
    const databaseErrors = await this.checkExistingUserConflicts(normalizedRows, tenantId);

    // Combine all errors
    const allErrors = [...validationErrors, ...databaseErrors];

    // Build response
    const response = this.buildValidationResponse(normalizedRows, allErrors);
    return response;
  }

  /**
   * Checks for duplicate emails and usernames in the database
   */
  private async checkExistingUserConflicts(rows: NormalizedUserRow[], tenantId: UUID): Promise<BulkUploadErrorDTO[]> {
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
      const getUsersByEmailAndUsername = await this.userRepo.getUsers({
        tenantId,
        filters: {
          emails: Array.from(uniqueEmails),
          usernames: Array.from(uniqueUsernames),
        },
      });

      // Create lookup sets for fast checking - build in single pass
      const existingEmails = new Set<string>();
      const existingUsernames = new Set<string>();

      for (const user of getUsersByEmailAndUsername.users) {
        existingEmails.add(user.email.toLowerCase());
      }

      for (const user of getUsersByEmailAndUsername.users) {
        existingUsernames.add(user.username);
      }

      // Check each row for conflicts
      for (const row of rows) {
        const rowNumber = row.rowIndex;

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
      success: !errorRowNumbers.has(row.rowIndex),
      rowNumber: row.rowIndex,
      // user and error will be populated during actual creation
    }));

    return {
      totalProcessed,
      successCount,
      errorCount,
      results,
      errors,
      normalizedRows: rows,
    };
  }
}
