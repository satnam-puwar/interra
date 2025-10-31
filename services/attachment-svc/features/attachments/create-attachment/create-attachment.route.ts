import type { AttachmentLink } from '@domain/entities';
import { mapAttachmentToDTO } from '@features/schemas/';
import type { Resource } from '@intterra/authz';
import { BadValueError } from '@intterra/errors';
import {
  describeResource,
  errorResponseSchemas,
  tenantHeaderSchema,
  tenantResolutionMiddleware,
} from '@intterra/http';
import { UUID } from '@intterra/shared-domain/value-objects';
import { Type } from '@sinclair/typebox';
import {
  attachmentLinkResponseSchema,
  attachmentResponseSchema,
} from '@src/features/schemas/shared.schema';
import { SERVICE_NAME } from '@src/service-name';
import type { FastifyPluginCallback, FastifyRequest } from 'fastify';
import type { ICreateAttachmentUseCase } from './create-attachment.use-case';

// Request schemas
const attachmentUploadFormSchema = Type.Object({
  file: Type.String({ format: 'binary', description: 'The file to upload' }),
  fileName: Type.String({ minLength: 1, maxLength: 255, description: 'Name for the attachment' }),
  fileDescription: Type.Optional(
    Type.String({ maxLength: 1000, description: 'Optional description of the file' }),
  ),
  entityType: Type.Optional(
    Type.String({
      minLength: 1,
      maxLength: 100,
      description: 'Optional entity type to link to (e.g., "incident")',
    }),
  ),
  entityId: Type.Optional(
    Type.String({ format: 'uuid', description: 'Optional entity UUID to link to' }),
  ),
  linkMetadata: Type.Optional(
    Type.String({ description: 'Optional JSON string containing link metadata' }),
  ), // JSON string, validate after parsing
});

// Response schemas
const attachmentUploadResponseSchema = Type.Object({
  attachment: attachmentResponseSchema,
  link: Type.Optional(attachmentLinkResponseSchema),
});

interface AttachmentLinkDTO {
  id: string;
  createdAt: string;
  createdBy: string;
  updatedAt: string;
  updatedBy: string;
  attributes: {
    tenantId: string;
    attachmentId: string;
    entityType: string;
    entityId: string;
    metadata?: Record<string, unknown> | null | undefined;
  };
}

function mapAttachmentLinkToDTO(link: AttachmentLink): AttachmentLinkDTO {
  return {
    id: link.id.attributes.value,
    createdAt: link.createdAt.toISOString(),
    createdBy: link.createdBy.attributes.value,
    updatedAt: link.updatedAt.toISOString(),
    updatedBy: link.updatedBy.attributes.value,
    attributes: {
      tenantId: link.attributes.tenantId.attributes.value,
      attachmentId: link.attributes.attachmentId.attributes.value,
      entityType: link.attributes.entityType,
      entityId: link.attributes.entityId.attributes.value,
      metadata: link.attributes.metadata,
    },
  };
}

export interface CreateAttachmentRouteOptions {
  createAttachment: ICreateAttachmentUseCase;
}

export const createAttachmentRoute: FastifyPluginCallback<CreateAttachmentRouteOptions> = (
  fastify,
  opts,
  done,
) => {
  const { createAttachment } = opts;

  fastify.route({
    method: 'POST',
    url: '/',
    preHandler: [tenantResolutionMiddleware],
    schema: {
      tags: ['Attachments'],
      summary: 'Upload a file attachment',
      description:
        'Upload a file and create an attachment record. Optionally link to an entity. Accepts multipart/form-data with fields: file (required), fileName (required), fileDescription (optional), entityType (optional), entityId (optional), linkMetadata (optional JSON string).',
      security: [{ bearerAuth: [] }],
      headers: tenantHeaderSchema,
      consumes: ['multipart/form-data'],
      body: attachmentUploadFormSchema,
      response: {
        201: attachmentUploadResponseSchema,
        400: errorResponseSchemas[400],
        401: errorResponseSchemas[401],
        403: errorResponseSchemas[403],
      },
    },
    // Skip JSON schema validation for multipart/form-data
    // The body schema above is only for Swagger UI documentation
    validatorCompiler: (): (() => true) => {
      return () => true;
    },
    config: {
      auth: {
        requires: [
          {
            action: 'attachment:create',
            resource: (req: FastifyRequest): Resource => {
              return describeResource(req, 'attachment', SERVICE_NAME);
            },
          },
        ],
      },
    },
    handler: async (req, reply) => {
      const { principal, resolvedTenantId } = req;

      // Handle multipart file upload
      const data = await req.file();
      if (data?.file === undefined || data?.file === null) {
        req.log.warn('No file uploaded in the request');
        throw new BadValueError('No file uploaded');
      }

      const fileBuffer = await data.toBuffer();

      // Extract form fields from multipart data
      // Fields in @fastify/multipart come as Multipart objects with a 'value' property for strings
      const getFieldValue = (fieldName: string): string | undefined => {
        const field = data.fields[fieldName];
        if (!field) return undefined;
        if (Array.isArray(field)) return undefined;
        return 'value' in field ? (field.value as string) : undefined;
      };

      const fileName = getFieldValue('fileName');
      const fileDescription = getFieldValue('fileDescription');
      const entityType = getFieldValue('entityType');
      const entityId = getFieldValue('entityId');
      const linkMetadata = getFieldValue('linkMetadata');

      // Validate required fields
      if (fileName == null || fileName === '') {
        req.log.warn('fileName is required but missing in the request');
        throw new BadValueError('fileName is required');
      }

      // fileName length constraints (min 1, max 255)
      if (fileName.length < 1 || fileName.length > 255) {
        req.log.warn({ fileName }, 'fileName length out of bounds');
        throw new BadValueError('fileName must be between 1 and 255 characters');
      }

      // fileDescription max length (1000)
      if (fileDescription != null && fileDescription !== '') {
        if (fileDescription.length > 1000) {
          req.log.warn({ fileDescription }, 'fileDescription too long');
          throw new BadValueError('fileDescription must be at most 1000 characters');
        }
      }

      // Validate entityType length if provided (min 1, max 100)
      if (entityType != null && entityType !== '') {
        if (entityType.length < 1 || entityType.length > 100) {
          req.log.warn({ entityType }, 'entityType must be between 1 and 100 characters');
          throw new BadValueError('entityType must be between 1 and 100 characters');
        }
      }

      // entityId must be a valid UUID if present
      if (entityId != null && entityId !== '') {
        try {
          new UUID(entityId);
        } catch (error) {
          req.log.warn({ error, entityId }, 'Invalid UUID format for entityId');
          throw new BadValueError('entityId must be a valid UUID');
        }
      }

      // Validate linkMetadata is valid JSON if provided
      if (linkMetadata != null && linkMetadata !== '') {
        try {
          JSON.parse(linkMetadata);
        } catch (error) {
          req.log.warn({ error, linkMetadata }, 'Invalid JSON in linkMetadata field');
          throw new BadValueError('linkMetadata must be valid JSON');
        }
      }

      const result = await createAttachment.execute({
        data: {
          fileName,
          fileDescription: fileDescription ?? undefined,
          fileBuffer,
          contentType: data.mimetype,
          createdBy: principal.userId,
          entityType: entityType ?? undefined,
          entityId:
            entityId !== undefined && entityId != null && entityId !== ''
              ? ((): UUID => {
                  try {
                    return new UUID(entityId);
                  } catch (error) {
                    req.log.warn({ error, entityId }, 'Invalid UUID format for entityId');
                    throw new BadValueError('entityId must be a valid UUID');
                  }
                })()
              : undefined,
          linkMetadata:
            linkMetadata !== undefined && linkMetadata !== null && linkMetadata !== ''
              ? ((): Record<string, unknown> | undefined => {
                  try {
                    return JSON.parse(linkMetadata);
                  } catch (error) {
                    req.log.warn({ error, linkMetadata }, 'Invalid JSON in linkMetadata field');
                    throw new BadValueError('linkMetadata must be valid JSON');
                  }
                })()
              : undefined,
        },
        context: {
          principal,
          tenantId: resolvedTenantId,
        },
      });

      return reply.code(201).send({
        attachment: mapAttachmentToDTO(result.attachment),
        link: result.link !== undefined ? mapAttachmentLinkToDTO(result.link) : undefined,
      });
    },
  });

  done();
};
