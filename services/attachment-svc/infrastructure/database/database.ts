import type { AttachmentsTable } from './schemas/attachments-table';
import type { AttachmentLinksTable } from './schemas/attachment-links-table';

export interface AttachmentDatabase {
  'attachment.attachments': AttachmentsTable;
  'attachment.attachment_links': AttachmentLinksTable;
}
