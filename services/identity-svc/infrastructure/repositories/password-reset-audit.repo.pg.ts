// infrastructure/repositories/password-reset-audit.repo.pg.ts

import type { Kysely } from 'kysely';
import type { IdentityDatabase } from '../database/database';
import type {
  IPasswordResetAuditRepository,
  PasswordResetAuditEntry,
  AuditLogFilters,
} from '../../domain/interfaces/password-reset-audit-repo.interface';
import { UUID } from '@intterra/shared-domain/value-objects';

export class PgPasswordResetAuditRepo implements IPasswordResetAuditRepository {
  constructor(private readonly db: Kysely<IdentityDatabase>) {}

  async logResetAttempt(entry: PasswordResetAuditEntry): Promise<void> {
    await this.db
      .insertInto('identity.password_reset_audit')
      .values({
        id: entry.id?.attributes.value ?? new UUID().attributes.value,
        userId: entry.userId.attributes.value,
        tenantId: entry.tenantId.attributes.value,
        initiatedBy: entry.initiatedBy.attributes.value,
        initiatorEmail: entry.initiatorEmail,
        targetUserEmail: entry.targetUserEmail,
        status: entry.status,
        errorMessage: entry.errorMessage ?? null,
        createdAt: entry.createdAt ?? new Date(),
      })
      .execute();
  }

  async getAuditLogs(filters: AuditLogFilters): Promise<PasswordResetAuditEntry[]> {
    let query = this.db
      .selectFrom('identity.password_reset_audit')
      .selectAll()
      .where('tenantId', '=', filters.tenantId.attributes.value);

    // Apply optional filters
    if (filters.userId) {
      query = query.where('userId', '=', filters.userId.attributes.value);
    }

    if (filters.initiatedBy) {
      query = query.where('initiatedBy', '=', filters.initiatedBy.attributes.value);
    }

    if (filters.status) {
      query = query.where('status', '=', filters.status);
    }

    if (filters.startDate) {
      query = query.where('createdAt', '>=', filters.startDate);
    }

    if (filters.endDate) {
      query = query.where('createdAt', '<=', filters.endDate);
    }

    // Order by most recent first
    query = query.orderBy('createdAt', 'desc');

    // Apply pagination
    if (filters.limit !== undefined) {
      query = query.limit(filters.limit);
    }

    if (filters.offset !== undefined) {
      query = query.offset(filters.offset);
    }

    const rows = await query.execute();

    return rows.map(row => ({
      id: new UUID(row.id),
      userId: new UUID(row.userId),
      tenantId: new UUID(row.tenantId),
      initiatedBy: new UUID(row.initiatedBy),
      initiatorEmail: row.initiatorEmail,
      targetUserEmail: row.targetUserEmail,
      status: row.status,
      errorMessage: row.errorMessage,
      createdAt: new Date(row.createdAt),
    }));
  }

  async countAuditLogs(filters: AuditLogFilters): Promise<number> {
    let query = this.db
      .selectFrom('identity.password_reset_audit')
      .select(eb => eb.fn.countAll<number>().as('count'))
      .where('tenantId', '=', filters.tenantId.attributes.value);

    // Apply same filters as getAuditLogs (excluding limit/offset)
    if (filters.userId) {
      query = query.where('userId', '=', filters.userId.attributes.value);
    }

    if (filters.initiatedBy) {
      query = query.where('initiatedBy', '=', filters.initiatedBy.attributes.value);
    }

    if (filters.status) {
      query = query.where('status', '=', filters.status);
    }

    if (filters.startDate) {
      query = query.where('createdAt', '>=', filters.startDate);
    }

    if (filters.endDate) {
      query = query.where('createdAt', '<=', filters.endDate);
    }

    const result = await query.executeTakeFirst();
    return result?.count ?? 0;
  }
}
