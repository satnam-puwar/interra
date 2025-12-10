import type { BulkUserInput, NormalizedUserRow, BulkUploadErrorDTO } from '@app/dtos/bulk-user';
import { User } from '@domain/entities/user';
import type { Role } from '@domain/entities/role';
import type { Group } from '@domain/entities/group';
import { UUID } from '@intterra/shared-domain/value-objects/uuid';

export interface BulkValidationResult {
  normalizedRows: NormalizedUserRow[];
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
    const normalizedRows: NormalizedUserRow[] = [];
    const errors: BulkUploadErrorDTO[] = [];

    // Single pass: normalize
    users.forEach((user, index) => {
      const rowIndex = index + 1;
      normalizedRows.push(this.normalizeUserRow(user, rowIndex));
    });

    if (existingRoles.length === 0 && existingGroups.length === 0) {
      return { normalizedRows, errors };
    }

    const roleGroupErrors: BulkUploadErrorDTO[] = [];

    try {
      // Phase 1: convert all normalized rows into User entities (entity will validate fields)
      const createdUsers: Array<{ row: NormalizedUserRow; entity?: User }> = [];

      for (const row of normalizedRows) {
        const rowNumber = row.rowIndex;
        try {
          const userEntity = User.create(
            {
              authId: new UUID(),
              tenantId: tenantId,
              firstName: row.firstName,
              middleName: null,
              lastName: row.lastName,
              email: row.email,
              username: row.username,
              phoneNumber: row.phoneNumber ?? '',
            },
            [],
            new UUID(),
            new UUID(),
          );

          createdUsers.push({ row, entity: userEntity });
        } catch (err) {
          const msg = err instanceof Error ? err.message : String(err);
          roleGroupErrors.push({ type: 'SCHEMA_ERROR', message: `Row ${rowNumber}: ${msg}`, rowNumber });
          createdUsers.push({ row });
        }
      }

      // After creating entities, check for duplicate email and username within payload in one pass
      const seenEmailMap = new Map<string, number>();
      const seenUsernameMap = new Map<string, number>();
      for (const { row } of createdUsers) {
        const rowNumber = row.rowIndex;
        const emailKey = row.emailLower;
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

        const usernameKey = row.usernameNorm;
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
        const rowNumber = row.rowIndex;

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

    return { normalizedRows, errors: [...errors, ...roleGroupErrors] };
  }

  /**
   * Normalizes a single user row
   */
  private static normalizeUserRow(user: BulkUserInput, rowIndex: number): NormalizedUserRow {
    // Trim and normalize strings
    const firstName = (user.firstName || '').toString().trim();
    const lastName = (user.lastName || '').toString().trim();
    const email = (user.email || '').toString().trim();
    const username = (user.username || '').toString().trim();
    const phoneNumber =
      user.phoneNumber != null && user.phoneNumber !== '' ? user.phoneNumber.toString().trim() : undefined;

    // Normalize email to lowercase for uniqueness checks
    const emailLower = email.toLowerCase();

    const usernameNorm = username.toLowerCase();

    // Normalize roles and groups arrays
    const roles = Array.isArray(user.roles) ? user.roles.map(role => String(role).trim()).filter(Boolean) : [];
    const groups = Array.isArray(user.groups) ? user.groups.map(group => String(group).trim()).filter(Boolean) : [];

    // Build normalized row with required fields first
    const normalizedRow: NormalizedUserRow = {
      ...user,
      firstName,
      lastName,
      email,
      username,
      roles,
      groups,
      emailLower,
      usernameNorm,
      rowIndex,
    };

    if (phoneNumber !== undefined) normalizedRow.phoneNumber = phoneNumber;

    return normalizedRow;
  }
}
