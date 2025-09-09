import { describe, it, expect, vi, beforeEach } from 'vitest';
import type { MockedObject } from 'vitest';
import { TermsAndConditionsService } from './terms-and-conditions';
import type { ITermsAndConditionsRepository } from '../../domain/interfaces/terms-and-conditions-repo';
import type { UpsertTermsPayload } from '../../domain/interfaces/terms-and-conditions-service';
import { TermsAndConditions } from '../../domain/entities/terms-and-conditions';
import { UUID } from '@intterra/shared-domain/value-objects';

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
      getLatestByTenantId: vi.fn(),
      save: vi.fn(),
      getByTenantId: vi.fn(),
      getById: vi.fn(),
      getTenantSettings: vi.fn(),
    } as MockedObject<ITermsAndConditionsRepository>;

    service = new TermsAndConditionsService(mockRepository);
  });

  describe('getLatestTerms', () => {
    it('should return the latest terms and conditions for a tenant without specific locale', async () => {
      mockRepository.getLatestByTenantId.mockResolvedValue(mockTermsAndConditions);

      const result = await service.getLatestTerms(mockTenantId);

      expect(result).toBe(mockTermsAndConditions);
      expect(mockRepository.getLatestByTenantId).toHaveBeenCalledWith(mockTenantId, undefined);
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

      mockRepository.getLatestByTenantId.mockResolvedValue(mockSpanishTerms);

      const result = await service.getLatestTerms(mockTenantId, 'es');

      expect(result).toBe(mockSpanishTerms);
      expect(mockRepository.getLatestByTenantId).toHaveBeenCalledWith(mockTenantId, 'es');
    });

    it('should return null if no terms and conditions exist for the tenant', async () => {
      mockRepository.getLatestByTenantId.mockResolvedValue(null);

      const result = await service.getLatestTerms(mockTenantId);

      expect(result).toBeNull();
      expect(mockRepository.getLatestByTenantId).toHaveBeenCalledWith(mockTenantId, undefined);
    });
  });

  describe('upsertTerms', () => {
    const basePayload: UpsertTermsPayload = {
      tenantId: mockTenantId.attributes.value,
      version: '2.0',
      locale: 'en',
      title: 'Updated Terms',
      bodyHtml: '<h1>Updated Terms</h1><p>Updated content</p>',
      effectiveAt: new Date('2025-10-01T00:00:00.000Z'),
      isActive: true,
      actorId: mockUserId.attributes.value,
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
              tenantId: payload.tenantId,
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

      it('should create new terms and conditions when ID provided but record does not exist', async () => {
        const payload = { ...basePayload, id: mockTermsId.attributes.value };
        mockRepository.getById.mockResolvedValue(null);
        mockRepository.save.mockResolvedValue(mockTermsAndConditions);

        const result = await service.upsertTerms(payload);

        expect(result).toBe(mockTermsAndConditions);
        expect(mockRepository.getById).toHaveBeenCalledWith(mockTermsId);
        expect(mockRepository.save).toHaveBeenCalledWith(
          expect.objectContaining({
            id: mockTermsId,
            attributes: expect.objectContaining({
              tenantId: payload.tenantId,
              version: payload.version,
              locale: payload.locale,
              title: payload.title,
              bodyHtml: payload.bodyHtml,
              effectiveAt: payload.effectiveAt,
              isActive: payload.isActive,
            }),
          }),
        );
      });
    });

    describe('UPDATE operation', () => {
      it('should update existing terms and conditions when ID provided and record exists', async () => {
        const payload = { ...basePayload, id: mockTermsId.attributes.value };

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
        const payload = { ...basePayload, id: mockTermsId.attributes.value };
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
        const payload = { ...basePayload, id: mockTermsId.attributes.value };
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
        const payload = { ...basePayload, id: mockTermsId.attributes.value };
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
});
