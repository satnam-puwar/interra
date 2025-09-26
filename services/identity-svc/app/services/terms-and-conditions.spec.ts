import { describe, it, expect, vi, beforeEach } from 'vitest';
import type { MockedObject } from 'vitest';
import { TermsAndConditionsService } from './terms-and-conditions';
import type { ITermsAndConditionsRepository } from '../../domain/interfaces/terms-and-conditions-repo';
import type { UpsertTermsPayload } from '../../domain/interfaces/terms-and-conditions-service';
import { TermsAndConditions } from '../../domain/entities/terms-and-conditions';
import { UUID } from '@intterra/shared-domain/value-objects';
import { NotFoundError, ForbiddenError } from '@intterra/errors';

describe('TermsAndConditionsService', () => {
  let service: TermsAndConditionsService;
  let mockRepository: MockedObject<ITermsAndConditionsRepository>;

  const mockTenantId = new UUID('b7e04f12-9c4d-4e2b-8a6f-3d1c8a5e7b4f');
  const mockUserId = new UUID('a2c98d6f-7b1e-4c5d-8a3f-9e8c4b2a6f5d');
  const mockTermsId = new UUID('c7f15a23-8d5e-4f6b-9a8f-4e2d9b6c8e5f');

  const mockTermsAndConditions = TermsAndConditions.create(
    {
      tenantId: mockTenantId.attributes.value,
      version: '1.0',
      locale: 'en',
      title: 'Test Terms',
      bodyHtml: '<h1>Test Terms</h1><p>Content</p>',
      effectiveAt: new Date('2025-09-01T00:00:00.000Z'),
      isActive: true,
    },
    mockUserId,
    mockUserId,
  );

  beforeEach(() => {
    mockRepository = {
      getByTenantId: vi.fn(),
      save: vi.fn(),
      getById: vi.fn(),
      getTenantSettings: vi.fn(),
    } as MockedObject<ITermsAndConditionsRepository>;

    service = new TermsAndConditionsService(mockRepository);
  });

  describe('getLatestTerms', () => {
    it('should return the latest terms and conditions for a tenant without specific locale', async () => {
      mockRepository.getByTenantId.mockResolvedValue(mockTermsAndConditions);

      const result = await service.getLatestTerms(mockTenantId);

      expect(result).toBe(mockTermsAndConditions);
      expect(mockRepository.getByTenantId).toHaveBeenCalledWith(mockTenantId, undefined);
    });

    it('should return the latest terms and conditions for a tenant with specific locale', async () => {
      const mockSpanishTerms = TermsAndConditions.create(
        {
          tenantId: mockTenantId.attributes.value,
          version: '1.0',
          locale: 'es',
          title: 'Términos de Prueba',
          bodyHtml: '<h1>Términos de Prueba</h1><p>Contenido</p>',
          effectiveAt: new Date('2025-09-01T00:00:00.000Z'),
          isActive: true,
        },
        mockUserId,
        mockUserId,
      );

      mockRepository.getByTenantId.mockResolvedValue(mockSpanishTerms);

      const result = await service.getLatestTerms(mockTenantId, 'es');

      expect(result).toBe(mockSpanishTerms);
      expect(mockRepository.getByTenantId).toHaveBeenCalledWith(mockTenantId, 'es');
    });

    it('should return null if no terms and conditions exist for the tenant', async () => {
      mockRepository.getByTenantId.mockResolvedValue(null);

      const result = await service.getLatestTerms(mockTenantId);

      expect(result).toBeNull();
      expect(mockRepository.getByTenantId).toHaveBeenCalledWith(mockTenantId, undefined);
    });
  });

  describe('upsertTerms', () => {
    const basePayload: UpsertTermsPayload = {
      tenantId: mockTenantId,
      version: '2.0',
      locale: 'en',
      title: 'Updated Terms',
      bodyHtml: '<h1>Updated Terms</h1><p>Updated content</p>',
      effectiveAt: new Date('2025-10-01T00:00:00.000Z'),
      isActive: true,
      actorId: mockUserId,
    };

    describe('CREATE operation', () => {
      it('should create new terms and conditions when no ID provided', async () => {
        const payload = { ...basePayload };
        mockRepository.getById.mockResolvedValue(null);
        mockRepository.save.mockResolvedValue(mockTermsAndConditions);

        const result = await service.upsertTerms(payload);

        expect(result).toBe(mockTermsAndConditions);
        expect(mockRepository.save).toHaveBeenCalledWith(
          expect.objectContaining({
            attributes: expect.objectContaining({
              tenantId: payload.tenantId.attributes.value,
              version: payload.version,
              locale: payload.locale,
              title: payload.title,
              bodyHtml: payload.bodyHtml,
              effectiveAt: payload.effectiveAt,
              isActive: payload.isActive,
            }),
            createdBy: expect.any(UUID),
            updatedBy: expect.any(UUID),
          }),
        );
      });

      it('should throw NotFoundError when ID provided but record does not exist', async () => {
        const payload = { ...basePayload, id: mockTermsId };
        mockRepository.getById.mockResolvedValue(null);

        await expect(service.upsertTerms(payload)).rejects.toThrow(
          new NotFoundError(`Terms & Conditions with ID ${mockTermsId.attributes.value} not found`),
        );

        expect(mockRepository.getById).toHaveBeenCalledWith(mockTermsId);
        expect(mockRepository.save).not.toHaveBeenCalled();
      });
    });

    describe('UPDATE operation', () => {
      it('should update existing terms and conditions when ID provided and record exists', async () => {
        const payload = { ...basePayload, id: mockTermsId };

        // Create a spy for the updateDetails method
        const updateDetailsSpy = vi.spyOn(mockTermsAndConditions, 'updateDetails');

        mockRepository.getById.mockResolvedValue(mockTermsAndConditions);
        mockRepository.save.mockResolvedValue(mockTermsAndConditions);

        const result = await service.upsertTerms(payload);

        expect(result).toBe(mockTermsAndConditions);
        expect(mockRepository.getById).toHaveBeenCalledWith(mockTermsId);
        expect(updateDetailsSpy).toHaveBeenCalledWith(
          payload.title,
          payload.bodyHtml,
          payload.effectiveAt,
          payload.isActive,
          expect.any(UUID),
        );
        expect(mockRepository.save).toHaveBeenCalledWith(mockTermsAndConditions);
      });

      it('should not change isActive when not provided in payload during update', async () => {
        const payload = { ...basePayload, id: mockTermsId };
        delete (payload as any).isActive;

        const updateDetailsSpy = vi.spyOn(mockTermsAndConditions, 'updateDetails');

        mockRepository.getById.mockResolvedValue(mockTermsAndConditions);
        mockRepository.save.mockResolvedValue(mockTermsAndConditions);

        await service.upsertTerms(payload);

        expect(updateDetailsSpy).toHaveBeenCalledWith(
          payload.title,
          payload.bodyHtml,
          payload.effectiveAt,
          undefined, // isActive should be undefined
          expect.any(UUID),
        );
      });
    });

    describe('Error handling', () => {
      it('should handle repository errors during save', async () => {
        const payload = { ...basePayload };
        const error = new Error('Database connection failed');

        mockRepository.getById.mockResolvedValue(null);
        mockRepository.save.mockRejectedValue(error);

        await expect(service.upsertTerms(payload)).rejects.toThrow('Database connection failed');
      });

      it('should handle repository errors during getById', async () => {
        const payload = { ...basePayload, id: mockTermsId };
        const error = new Error('Database connection failed');

        mockRepository.getById.mockRejectedValue(error);

        await expect(service.upsertTerms(payload)).rejects.toThrow('Database connection failed');
      });
    });

    describe('Actor ID conversion', () => {
      it('should correctly convert string actor ID to UUID for create operation', async () => {
        const payload = { ...basePayload };
        mockRepository.getById.mockResolvedValue(null);
        mockRepository.save.mockResolvedValue(mockTermsAndConditions);

        await service.upsertTerms(payload);

        expect(mockRepository.save).toHaveBeenCalledWith(
          expect.objectContaining({
            createdBy: expect.any(UUID),
            updatedBy: expect.any(UUID),
          }),
        );
      });

      it('should correctly convert string actor ID to UUID for update operation', async () => {
        const payload = { ...basePayload, id: mockTermsId };
        const updateDetailsSpy = vi.spyOn(mockTermsAndConditions, 'updateDetails');

        mockRepository.getById.mockResolvedValue(mockTermsAndConditions);
        mockRepository.save.mockResolvedValue(mockTermsAndConditions);

        await service.upsertTerms(payload);

        expect(updateDetailsSpy).toHaveBeenCalledWith(
          expect.any(String),
          expect.any(String),
          expect.any(Date),
          expect.any(Boolean),
          expect.any(UUID),
        );
      });
    });
  });

  describe('enableTerms', () => {
    it('should enable existing terms and conditions by ID', async () => {
      // Arrange
      const termsId = mockTermsId.attributes.value;
      const tenantId = mockTenantId.attributes.value;
      const actorId = mockUserId.attributes.value;
      const activateSpy = vi.spyOn(mockTermsAndConditions, 'activate');

      mockRepository.getById.mockResolvedValue(mockTermsAndConditions);
      mockRepository.save.mockResolvedValue(mockTermsAndConditions);

      // Act
      const result = await service.enableTerms(termsId, tenantId, actorId);

      // Assert
      expect(result).toBe(mockTermsAndConditions);
      expect(mockRepository.getById).toHaveBeenCalledWith(new UUID(termsId));
      expect(activateSpy).toHaveBeenCalledWith(new UUID(actorId));
      expect(mockRepository.save).toHaveBeenCalledWith(mockTermsAndConditions);
    });

    it('should throw NotFoundError when terms and conditions do not exist', async () => {
      // Arrange
      const termsId = mockTermsId.attributes.value;
      const tenantId = mockTenantId.attributes.value;
      const actorId = mockUserId.attributes.value;

      mockRepository.getById.mockResolvedValue(null);

      // Act & Assert
      await expect(service.enableTerms(termsId, tenantId, actorId)).rejects.toThrow(
        new NotFoundError(`Terms & Conditions with ID ${termsId} not found`),
      );

      expect(mockRepository.getById).toHaveBeenCalledWith(new UUID(termsId));
      expect(mockRepository.save).not.toHaveBeenCalled();
    });

    it('should handle repository errors during getById', async () => {
      // Arrange
      const termsId = mockTermsId.attributes.value;
      const tenantId = mockTenantId.attributes.value;
      const actorId = mockUserId.attributes.value;
      const error = new Error('Database connection failed');

      mockRepository.getById.mockRejectedValue(error);

      // Act & Assert
      await expect(service.enableTerms(termsId, tenantId, actorId)).rejects.toThrow(
        'Database connection failed',
      );

      expect(mockRepository.getById).toHaveBeenCalledWith(new UUID(termsId));
      expect(mockRepository.save).not.toHaveBeenCalled();
    });

    it('should handle repository errors during save', async () => {
      // Arrange
      const termsId = mockTermsId.attributes.value;
      const tenantId = mockTenantId.attributes.value;
      const actorId = mockUserId.attributes.value;
      const error = new Error('Database save failed');

      mockRepository.getById.mockResolvedValue(mockTermsAndConditions);
      mockRepository.save.mockRejectedValue(error);

      // Act & Assert
      await expect(service.enableTerms(termsId, tenantId, actorId)).rejects.toThrow(
        'Database save failed',
      );

      expect(mockRepository.getById).toHaveBeenCalledWith(new UUID(termsId));
      expect(mockRepository.save).toHaveBeenCalledWith(mockTermsAndConditions);
    });

    it('should throw ForbiddenError when tenantId does not match', async () => {
      // Arrange
      const termsId = mockTermsId.attributes.value;
      const wrongTenantId = 'different-tenant-id';
      const actorId = mockUserId.attributes.value;

      mockRepository.getById.mockResolvedValue(mockTermsAndConditions);

      // Act & Assert
      await expect(service.enableTerms(termsId, wrongTenantId, actorId)).rejects.toThrow(
        new ForbiddenError(`Access denied to Terms & Conditions for tenant ${wrongTenantId}`),
      );

      expect(mockRepository.getById).toHaveBeenCalledWith(new UUID(termsId));
      expect(mockRepository.save).not.toHaveBeenCalled();
    });
  });

  describe('disableTerms', () => {
    it('should disable existing terms and conditions by ID', async () => {
      // Arrange
      const termsId = mockTermsId.attributes.value;
      const tenantId = mockTenantId.attributes.value;
      const actorId = mockUserId.attributes.value;
      const deactivateSpy = vi.spyOn(mockTermsAndConditions, 'deactivate');

      mockRepository.getById.mockResolvedValue(mockTermsAndConditions);
      mockRepository.save.mockResolvedValue(mockTermsAndConditions);

      // Act
      const result = await service.disableTerms(termsId, tenantId, actorId);

      // Assert
      expect(result).toBe(mockTermsAndConditions);
      expect(mockRepository.getById).toHaveBeenCalledWith(new UUID(termsId));
      expect(deactivateSpy).toHaveBeenCalledWith(new UUID(actorId));
      expect(mockRepository.save).toHaveBeenCalledWith(mockTermsAndConditions);
    });

    it('should throw NotFoundError when terms and conditions do not exist', async () => {
      // Arrange
      const termsId = mockTermsId.attributes.value;
      const tenantId = mockTenantId.attributes.value;
      const actorId = mockUserId.attributes.value;

      mockRepository.getById.mockResolvedValue(null);

      // Act & Assert
      await expect(service.disableTerms(termsId, tenantId, actorId)).rejects.toThrow(
        new NotFoundError(`Terms & Conditions with ID ${termsId} not found`),
      );

      expect(mockRepository.getById).toHaveBeenCalledWith(new UUID(termsId));
      expect(mockRepository.save).not.toHaveBeenCalled();
    });

    it('should handle repository errors during getById', async () => {
      // Arrange
      const termsId = mockTermsId.attributes.value;
      const tenantId = mockTenantId.attributes.value;
      const actorId = mockUserId.attributes.value;
      const error = new Error('Database connection failed');

      mockRepository.getById.mockRejectedValue(error);

      // Act & Assert
      await expect(service.disableTerms(termsId, tenantId, actorId)).rejects.toThrow(
        'Database connection failed',
      );

      expect(mockRepository.getById).toHaveBeenCalledWith(new UUID(termsId));
      expect(mockRepository.save).not.toHaveBeenCalled();
    });

    it('should handle repository errors during save', async () => {
      // Arrange
      const termsId = mockTermsId.attributes.value;
      const tenantId = mockTenantId.attributes.value;
      const actorId = mockUserId.attributes.value;
      const error = new Error('Database save failed');

      mockRepository.getById.mockResolvedValue(mockTermsAndConditions);
      mockRepository.save.mockRejectedValue(error);

      // Act & Assert
      await expect(service.disableTerms(termsId, tenantId, actorId)).rejects.toThrow(
        'Database save failed',
      );

      expect(mockRepository.getById).toHaveBeenCalledWith(new UUID(termsId));
      expect(mockRepository.save).toHaveBeenCalledWith(mockTermsAndConditions);
    });

    it('should throw ForbiddenError when tenantId does not match', async () => {
      // Arrange
      const termsId = mockTermsId.attributes.value;
      const wrongTenantId = 'different-tenant-id';
      const actorId = mockUserId.attributes.value;

      mockRepository.getById.mockResolvedValue(mockTermsAndConditions);

      // Act & Assert
      await expect(service.disableTerms(termsId, wrongTenantId, actorId)).rejects.toThrow(
        new ForbiddenError(`Access denied to Terms & Conditions for tenant ${wrongTenantId}`),
      );

      expect(mockRepository.getById).toHaveBeenCalledWith(new UUID(termsId));
      expect(mockRepository.save).not.toHaveBeenCalled();
    });
  });
});
