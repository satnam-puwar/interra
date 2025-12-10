import type { BulkUserInput, BulkUploadErrorDTO } from '@app/dtos/bulk-user';
import { User } from '@domain/entities/user';
import type { Role } from '@domain/entities/role';
import type { Group } from '@domain/entities/group';
import { UUID } from '@intterra/shared-domain/value-objects/uuid';

export interface BulkValidationResult {
  rows: BulkUserInput[];
  errors: BulkUploadErrorDTO[];
}

export class BulkUserValidator {
  /**
   * Normalizes and validates the bulk user payload
   */
  static validateAndNormalize(
    users: BulkUserInput[],
    existingRoles: Role[],
    existingGroups: Group[],
    tenantId: UUID,
  ): BulkValidationResult {
    const errors: BulkUploadErrorDTO[] = [];
    // Phase 1: convert all normalized rows into User entities (entity will validate fields)
    const createdUsers: Array<{ row: BulkUserInput; entity?: User }> = [];

    if (existingRoles.length === 0 && existingGroups.length === 0) {
      return { rows: users, errors };
    }

    const roleGroupErrors: BulkUploadErrorDTO[] = [];

    try {
      users.forEach((user, index) => {
        const rowNumber = index + 1;
        user.rowNumber = rowNumber;
        try {
          const userEntity = User.create(
            {
              authId: new UUID(),
              tenantId: tenantId,
              firstName: user.firstName,
              middleName: null,
              lastName: user.lastName,
              email: user.email.toLowerCase(),
              username: user.username.toLowerCase(),
              ...(user.phoneNumber != null && { phoneNumber: user.phoneNumber }),
            },
            [],
            new UUID(),
            new UUID(),
          );
          createdUsers.push({ row: user, entity: userEntity });
        } catch (err) {
          const msg = err instanceof Error ? err.message : String(err);
          roleGroupErrors.push({ type: 'SCHEMA_ERROR', message: `Row ${rowNumber}: ${msg}`, rowNumber });
          createdUsers.push({ row: user });
        }
      });

      // After creating entities, check for duplicate email and username within payload in one pass
      const seenEmailMap = new Map<string, number>();
      const seenUsernameMap = new Map<string, number>();
      for (const { row } of createdUsers) {
        const rowNumber = row.rowNumber!;
        const emailKey = row.email.toLowerCase();
        if (seenEmailMap.has(emailKey)) {
          const firstSeen = seenEmailMap.get(emailKey)!;
          errors.push({
            type: 'DUPLICATE_IN_PAYLOAD',
            message: `Email already used in payload (first seen at row ${firstSeen})`,
            rowNumber,
          });
        } else {
          seenEmailMap.set(emailKey, rowNumber);
        }

        const usernameKey = row.username.toLowerCase();
        if (seenUsernameMap.has(usernameKey)) {
          const firstSeen = seenUsernameMap.get(usernameKey)!;
          errors.push({
            type: 'DUPLICATE_IN_PAYLOAD',
            message: `Username already used in payload (first seen at row ${firstSeen})`,
            rowNumber,
          });
        } else {
          seenUsernameMap.set(usernameKey, rowNumber);
        }
      }

      // Phase 2: assign roles and groups to each created entity and capture assignment errors
      const existingRoleNames = new Set<string>(existingRoles.map(r => r.attributes.name));
      const existingGroupNames = new Set<string>(existingGroups.map(g => g.attributes.name));

      // Prepare a lookup map for roles and groups by name
      const rolesMapByName = new Map<string, Role>();
      existingRoles.forEach(role => rolesMapByName.set(role.attributes.name, role));

      const groupsMapByName = new Map<string, Group>();
      existingGroups.forEach(group => groupsMapByName.set(group.attributes.name, group));

      for (const { row, entity } of createdUsers) {
        const rowNumber = row.rowNumber!;

        // Check for missing roles/groups first
        for (const roleName of row.roles ?? []) {
          if (!existingRoleNames.has(roleName)) {
            roleGroupErrors.push({
              type: 'ROLE_NOT_FOUND',
              message: `Role '${roleName}' not found or not accessible to tenant`,
              rowNumber,
            });
          }
        }

        for (const groupName of row.groups ?? []) {
          if (!existingGroupNames.has(groupName)) {
            roleGroupErrors.push({
              type: 'GROUP_NOT_FOUND',
              message: `Group '${groupName}' not found in tenant`,
              rowNumber,
            });
          }
        }

        if (!entity) continue; // skip assignment when entity creation failed

        const rolesToAssign = row.roles?.map(rn => rolesMapByName.get(rn)).filter(v => v !== undefined);

        if (rolesToAssign !== undefined && rolesToAssign.length > 0) {
          try {
            entity.setRoles(rolesToAssign);
          } catch (err) {
            const msg = err instanceof Error ? err.message : String(err);
            roleGroupErrors.push({ type: 'SCHEMA_ERROR', message: `Row ${rowNumber}: ${msg}`, rowNumber });
          }
        }

        const groupsToAssign = row.groups?.map(gn => groupsMapByName.get(gn)).filter(v => v !== undefined);

        if (groupsToAssign !== undefined && groupsToAssign.length > 0) {
          try {
            entity.setGroups(groupsToAssign);
          } catch (err) {
            const msg = err instanceof Error ? err.message : String(err);
            roleGroupErrors.push({ type: 'SCHEMA_ERROR', message: `Row ${rowNumber}: ${msg}`, rowNumber });
          }
        }
      }
    } catch (error) {
      throw error;
    }

    return { rows: createdUsers.map(cu => cu.row), errors: [...errors, ...roleGroupErrors] };
  }
}
