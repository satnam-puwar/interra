import { Attachment, type AttachmentSearchCriteria, type CreateAttachmentRequest } from '@domain/entities';
import type { PaginatedResult } from '@domain/entities/paginated-result';
import type { IAttachmentRepository } from '@domain/repositories';
import type { AttachmentDatabase } from '@infrastructure/database/database';
import type { AttachmentsTable } from '@infrastructure/database/schemas/attachments-table';
import type { Principal } from '@intterra/authz';
import { BadValueError } from '@intterra/errors';
import { UUID } from '@intterra/shared-domain/value-objects';
import type { Kysely, Selectable } from 'kysely';
import { sql } from 'kysely';

export class PgAttachmentRepository implements IAttachmentRepository {
  constructor(private readonly db: Kysely<AttachmentDatabase>) {}

  async create(request: CreateAttachmentRequest): Promise<Attachment> {
    const id = new UUID();

    // Ensure storageUri and fileHash are set by the caller
    if (!('storageUri' in request) || !('fileHash' in request)) {
      throw new BadValueError('storageUri and fileHash must be set by caller before creating attachment');
    }

    const result = await this.db
      .insertInto('attachment.attachments')
      .values({
        id: id.attributes.value,
        tenantId: request.tenantId.attributes.value,
        storageUri: request.storageUri,
        fileName: request.fileName,
        fileDescription: request.fileDescription ?? null,
        fileSize: request.fileBuffer.length,
        fileHash: request.fileHash,
        contentType: request.contentType,
        createdBy: request.createdBy.attributes.value,
        updatedBy: request.createdBy.attributes.value,
        version: 1,
        isDeleted: false,
      })
      .returningAll()
      .executeTakeFirstOrThrow();

    return PgAttachmentRepository.mapToEntity(result);
  }

  async findById(id: UUID, tenantId: UUID): Promise<Attachment | null> {
    const result = await this.db
      .selectFrom('attachment.attachments')
      .selectAll()
      .where('id', '=', id.attributes.value)
      .where('tenantId', '=', tenantId.attributes.value)
      .where('isDeleted', '=', false)
      .executeTakeFirst();

    return result ? PgAttachmentRepository.mapToEntity(result) : null;
  }

  async findByIds(ids: UUID[], tenantId: UUID): Promise<Attachment[]> {
    // Return empty array if no IDs provided
    if (ids.length === 0) {
      return [];
    }

    const idStrings = ids.map(id => id.attributes.value);

    const results = await this.db
      .selectFrom('attachment.attachments')
      .selectAll()
      .where('id', 'in', idStrings)
      .where('tenantId', '=', tenantId.attributes.value)
      .where('isDeleted', '=', false)
      .execute();

    return results.map(result => PgAttachmentRepository.mapToEntity(result));
  }

  async findMany(criteria: AttachmentSearchCriteria): Promise<PaginatedResult<Attachment>> {
    let query = this.db
      .selectFrom('attachment.attachments')
      .where('attachment.attachments.tenantId', '=', criteria.tenantId.attributes.value);

    if (!(criteria.includeDeleted ?? false)) {
      query = query.where('attachment.attachments.isDeleted', '=', false);
    }

    if (criteria.contentType !== null && criteria.contentType !== undefined) {
      query = query.where('attachment.attachments.contentType', '=', criteria.contentType);
    }

    if (criteria.fromDate) {
      query = query.where('attachment.attachments.createdAt', '>=', criteria.fromDate);
    }

    if (criteria.toDate) {
      query = query.where('attachment.attachments.createdAt', '<=', criteria.toDate);
    }

    if (criteria.entityType !== undefined && criteria.entityType !== null && criteria.entityId) {
      // Join with attachment_links to filter by entity
      query = query
        .innerJoin('attachment.attachment_links as al', 'al.attachmentId', 'attachment.attachments.id')
        .where('al.entityType', '=', criteria.entityType)
        .where('al.entityId', '=', criteria.entityId.attributes.value)
        .where('al.isDeleted', '=', false);
    }

    // build the query for the page data
    let pageDataQuery = query
      .selectAll('attachment.attachments')
      .orderBy('attachment.attachments.createdAt', criteria.sortOrder === 'asc' ? 'asc' : 'desc')
      .orderBy('attachment.attachments.id', 'asc');

    // Handle cursor-based pagination
    if (criteria.cursor != null) {
      const cursorData = PgAttachmentRepository.decodeCursor(criteria.cursor);
      if (criteria.sortOrder === 'asc') {
        pageDataQuery = pageDataQuery.where(eb =>
          eb.or([
            eb('attachment.attachments.createdAt', '>', cursorData.createdAt),
            eb.and([
              eb('attachment.attachments.createdAt', '=', cursorData.createdAt),
              eb('attachment.attachments.id', '>', cursorData.id),
            ]),
          ]),
        );
      } else {
        pageDataQuery = pageDataQuery.where(eb =>
          eb.or([
            eb('attachment.attachments.createdAt', '<', cursorData.createdAt),
            eb.and([
              eb('attachment.attachments.createdAt', '=', cursorData.createdAt),
              eb('attachment.attachments.id', '<', cursorData.id),
            ]),
          ]),
        );
      }
    }

    // Fetch one more than limit to check if there are more results
    const limit = Math.min(criteria.limit, 1000);

    // Get the data rows matching the filters
    const results = await pageDataQuery.limit(limit + 1).execute();

    const hasMore = results.length > limit;
    const data = results.slice(0, limit).map(r => PgAttachmentRepository.mapToEntity(r));

    const nextCursor =
      hasMore && data.length > 0
        ? PgAttachmentRepository.encodeCursor({
            createdAt: data[data.length - 1].createdAt,
            id: data[data.length - 1].id.attributes.value,
          })
        : undefined;

    let totalCount = data.length;
    if (hasMore) {
      const countResult = await query.select(eb => eb.fn.countAll<number>().as('count')).executeTakeFirst();
      totalCount = countResult?.count ?? 0;
    }

    return {
      data,
      pagination: {
        limit,
        hasMore,
        nextCursor,
        totalCount,
      },
    };
  }

  async update(id: UUID, updates: Partial<Attachment>, principal: Principal, tenantId: UUID): Promise<Attachment> {
    let query = this.db
      .updateTable('attachment.attachments')
      .set({
        updatedBy: principal.userId.attributes.value,
        updatedAt: sql`now()`,
        version: sql`version + 1`,
      })
      .where('id', '=', id.attributes.value)
      .where('tenantId', '=', tenantId.attributes.value);

    if (updates.attributes?.fileDescription !== undefined) {
      query = query.set({ fileDescription: updates.attributes.fileDescription });
    }
    if (updates.isDeleted !== undefined) {
      query = query.set({ isDeleted: updates.isDeleted });
    }

    const result = await query.returningAll().executeTakeFirstOrThrow();

    return PgAttachmentRepository.mapToEntity(result);
  }

  async delete(id: UUID, principal: Principal, tenantId: UUID): Promise<void> {
    await this.db
      .updateTable('attachment.attachments')
      .set({
        isDeleted: true,
        updatedBy: principal.userId.attributes.value,
        updatedAt: sql`now()`,
        version: sql`version + 1`,
      })
      .where('id', '=', id.attributes.value)
      .where('tenantId', '=', tenantId.attributes.value)
      .execute();
  }

  async findByHash(hash: string, tenantId: UUID): Promise<Attachment | null> {
    const result = await this.db
      .selectFrom('attachment.attachments')
      .selectAll()
      .where('fileHash', '=', hash)
      .where('tenantId', '=', tenantId.attributes.value)
      .where('isDeleted', '=', false)
      .executeTakeFirst();

    return result ? PgAttachmentRepository.mapToEntity(result) : null;
  }

  private static mapToEntity(row: Selectable<AttachmentsTable>): Attachment {
    return Attachment.create(
      {
        tenantId: new UUID(row.tenantId),
        storageUri: row.storageUri,
        fileName: row.fileName,
        fileSize: Number(row.fileSize),
        contentType: row.contentType,
        fileHash: row.fileHash,
        fileDescription: row.fileDescription,
        version: row.version,
      },
      {
        id: new UUID(row.id),
        createdAt: new Date(row.createdAt),
        createdBy: new UUID(row.createdBy),
        updatedAt: new Date(row.updatedAt),
        updatedBy: new UUID(row.updatedBy),
        isDeleted: row.isDeleted,
      },
    );
  }

  private static encodeCursor(data: { createdAt: Date; id: string }): string {
    return Buffer.from(
      JSON.stringify({
        createdAt: data.createdAt.toISOString(),
        id: data.id,
      }),
    ).toString('base64');
  }

  private static decodeCursor(cursor: string): { createdAt: Date; id: string } {
    const decoded = JSON.parse(Buffer.from(cursor, 'base64').toString('utf-8'));
    return {
      createdAt: new Date(decoded.createdAt),
      id: decoded.id,
    };
  }
}
