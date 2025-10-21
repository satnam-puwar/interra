import type { Kysely, Selectable } from 'kysely';
import type { Principal } from '@intterra/authz';
import type { UUID } from '@intterra/shared-domain/value-objects';
import { UUID as UUIDClass } from '@intterra/shared-domain/value-objects';
import type { AttachmentDatabase } from '../database/database';
import type { IAttachmentRepository } from '../../domain/repositories/attachment.repo.interface';
import type {
  Attachment,
  CreateAttachmentRequest,
  AttachmentSearchCriteria,
} from '../../domain/entities/attachment.entity';
import type { PaginatedResult } from '../../domain/entities/paginated-result';
import type { AttachmentsTable } from '../database/schemas/attachments-table';

export class KyselyAttachmentRepository implements IAttachmentRepository {
  constructor(private readonly db: Kysely<AttachmentDatabase>) {}

  async create(request: CreateAttachmentRequest, _principal: Principal): Promise<Attachment> {
    const id = new UUIDClass();

    // Ensure storageUri and fileHash are set by the caller
    if (!('storageUri' in request) || !('fileHash' in request)) {
      throw new Error('storageUri and fileHash must be set by caller before creating attachment');
    }

    const result = await this.db
      .insertInto('attachment.attachments')
      .values({
        id: id.attributes.value,
        tenantId: request.tenantId.attributes.value,
        storageUri: (request as CreateAttachmentRequest & { storageUri: string }).storageUri,
        fileName: request.fileName,
        fileDescription: request.fileDescription ?? null,
        fileSize: request.fileBuffer.length,
        fileHash: (request as CreateAttachmentRequest & { fileHash: string }).fileHash,
        contentType: request.contentType,
        createdBy: request.createdBy.attributes.value,
        modifiedBy: request.createdBy.attributes.value,
        version: 1,
        deleted: false,
      })
      .returningAll()
      .executeTakeFirstOrThrow();

    return this.mapToEntity(result);
  }

  async findById(id: UUID, _principal: Principal): Promise<Attachment | null> {
    const result = await this.db
      .selectFrom('attachment.attachments')
      .selectAll()
      .where('id', '=', id.attributes.value)
      .where('deleted', '=', false)
      .executeTakeFirst();

    return result ? this.mapToEntity(result) : null;
  }

  async findMany(
    criteria: AttachmentSearchCriteria,
    _principal: Principal,
  ): Promise<PaginatedResult<Attachment>> {
    let query = this.db
      .selectFrom('attachment.attachments')
      .selectAll()
      .where('tenantId', '=', criteria.tenantId.attributes.value);

    if (!(criteria.includeDeleted ?? false)) {
      query = query.where('deleted', '=', false);
    }

    if (criteria.contentType !== null && criteria.contentType !== undefined) {
      query = query.where('contentType', '=', criteria.contentType);
    }

    if (criteria.fromDate) {
      query = query.where('createdAt', '>=', criteria.fromDate);
    }

    if (criteria.toDate) {
      query = query.where('createdAt', '<=', criteria.toDate);
    }

    if (criteria.entityType !== undefined && criteria.entityType !== null && criteria.entityId) {
      // Join with attachment_links to filter by entity
      query = query
        .innerJoin(
          'attachment.attachment_links as al',
          'al.attachmentId',
          'attachment.attachments.id',
        )
        .where('al.entityType', '=', criteria.entityType)
        .where('al.entityId', '=', criteria.entityId.attributes.value)
        .where('al.deleted', '=', false);
    }

    if (criteria.cursor !== undefined && criteria.cursor !== null) {
      const cursorData = this.decodeCursor(criteria.cursor);
      if (criteria.sortOrder === 'asc') {
        query = query.where(eb =>
          eb.or([
            eb('createdAt', '>', cursorData.createdAt),
            eb.and([eb('createdAt', '=', cursorData.createdAt), eb('id', '>', cursorData.id)]),
          ]),
        );
      } else {
        query = query.where(eb =>
          eb.or([
            eb('createdAt', '<', cursorData.createdAt),
            eb.and([eb('createdAt', '=', cursorData.createdAt), eb('id', '<', cursorData.id)]),
          ]),
        );
      }
    }

    // Apply ordering
    query = query
      .orderBy('createdAt', criteria.sortOrder === 'asc' ? 'asc' : 'desc')
      .orderBy('id', 'asc');

    // Fetch one more than limit to check if there are more results
    const limit = Math.min(criteria.limit, 1000);
    const results = await query.limit(limit + 1).execute();

    const hasMore = results.length > limit;
    const data = results.slice(0, limit).map(r => this.mapToEntity(r));

    const nextCursor =
      hasMore && data.length > 0
        ? this.encodeCursor({
            createdAt: data[data.length - 1].createdAt,
            id: data[data.length - 1].id.attributes.value,
          })
        : undefined;

    return {
      data,
      pagination: {
        limit,
        hasMore,
        nextCursor,
        totalCount: undefined, // Not calculated for performance
      },
    };
  }

  async update(id: UUID, updates: Partial<Attachment>, principal: Principal): Promise<Attachment> {
    const updateData: Partial<AttachmentsTable> & {
      modifiedBy: string;
      modifiedAt: Date;
      version: ReturnType<
        ReturnType<ReturnType<Kysely<AttachmentDatabase>['fn']>['$castTo']>['$notNull']>['plus']
      >;
    } = {
      modifiedBy: principal.userId.attributes.value,
      modifiedAt: new Date(),
      version: this.db.fn('version', ['version']).$castTo<number>().$notNull().plus(1),
    };

    if (updates.fileDescription !== undefined) updateData.fileDescription = updates.fileDescription;
    if (updates.deleted !== undefined) updateData.deleted = updates.deleted;

    const result = await this.db
      .updateTable('attachment.attachments')
      .set(updateData)
      .where('id', '=', id.attributes.value)
      .returningAll()
      .executeTakeFirstOrThrow();

    return this.mapToEntity(result);
  }

  async softDelete(id: UUID, principal: Principal): Promise<void> {
    await this.db
      .updateTable('attachment.attachments')
      .set({
        deleted: true,
        modifiedBy: principal.userId.attributes.value,
        modifiedAt: new Date(),
        version: this.db.fn('version', ['version']).$castTo<number>().$notNull().plus(1),
      })
      .where('id', '=', id.attributes.value)
      .execute();
  }

  async findByHash(
    hash: string,
    tenantId: UUID,
    _principal: Principal,
  ): Promise<Attachment | null> {
    const result = await this.db
      .selectFrom('attachment.attachments')
      .selectAll()
      .where('fileHash', '=', hash)
      .where('tenantId', '=', tenantId.attributes.value)
      .where('deleted', '=', false)
      .executeTakeFirst();

    return result ? this.mapToEntity(result) : null;
  }

  private mapToEntity(row: Selectable<AttachmentsTable>): Attachment {
    return {
      id: new UUIDClass(row.id),
      tenantId: new UUIDClass(row.tenantId),
      storageUri: row.storageUri,
      fileName: row.fileName,
      fileDescription: row.fileDescription,
      fileSize: Number(row.fileSize),
      fileHash: row.fileHash,
      contentType: row.contentType,
      createdAt: new Date(row.createdAt),
      createdBy: new UUIDClass(row.createdBy),
      modifiedAt: new Date(row.modifiedAt),
      modifiedBy: new UUIDClass(row.modifiedBy),
      version: row.version,
      deleted: row.deleted,
    };
  }

  private encodeCursor(data: { createdAt: Date; id: string }): string {
    return Buffer.from(
      JSON.stringify({
        createdAt: data.createdAt.toISOString(),
        id: data.id,
      }),
    ).toString('base64');
  }

  private decodeCursor(cursor: string): { createdAt: Date; id: string } {
    const decoded = JSON.parse(Buffer.from(cursor, 'base64').toString('utf-8'));
    return {
      createdAt: new Date(decoded.createdAt),
      id: decoded.id,
    };
  }
}
