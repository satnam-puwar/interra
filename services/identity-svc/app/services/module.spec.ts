import type { MockedObject } from 'vitest';
import { describe, it, beforeEach, expect, vi } from 'vitest';
import { ModuleService } from './module';
import type { ModuleAttributes } from '@domain/entities/module';
import { Module } from '@domain/entities/module';
import type { IModuleRepo } from '@domain/interfaces/module-repo';
import { UUID } from '@intterra/shared-domain/value-objects';

// Helper to create a mock module
function createMockModule(overrides: Partial<ModuleAttributes> = {}): Module {
  const attributes = {
    name: 'Test Module',
    description: 'Test module description',
    isActive: true,
    ...overrides,
  };

  return new Module(attributes, {
    id: new UUID(),
    createdAt: new Date('2024-01-01T00:00:00.000Z'),
    updatedAt: new Date('2024-01-01T00:00:00.000Z'),
    createdBy: new UUID(),
    updatedBy: new UUID(),
  });
}

describe('ModuleService', () => {
  let moduleService: ModuleService;
  let mockModuleRepo: MockedObject<IModuleRepo>;

  beforeEach(() => {
    mockModuleRepo = {
      getAllModules: vi.fn(),
      getModuleById: vi.fn(),
    };

    moduleService = new ModuleService(mockModuleRepo);
  });

  describe('getAllModules', () => {
    it('should return all modules from repository', async () => {
      const mockModules = [
        createMockModule({
          name: 'User Management',
          description: 'Manage users and permissions',
          isActive: true,
        }),
        createMockModule({
          name: 'Tenant Management',
          description: 'Manage tenant organizations',
          isActive: true,
        }),
        createMockModule({
          name: 'Role Management',
          description: 'Manage roles and permissions',
          isActive: false,
        }),
      ];

      mockModuleRepo.getAllModules.mockResolvedValue(mockModules);

      const result = await moduleService.getAllModules();

      expect(mockModuleRepo.getAllModules).toHaveBeenCalledTimes(1);
      expect(result).toEqual(mockModules);
      expect(result).toHaveLength(3);
    });

    it('should return empty array when no modules exist', async () => {
      mockModuleRepo.getAllModules.mockResolvedValue([]);

      const result = await moduleService.getAllModules();

      expect(mockModuleRepo.getAllModules).toHaveBeenCalledTimes(1);
      expect(result).toEqual([]);
      expect(result).toHaveLength(0);
    });

    it('should return modules with different active states', async () => {
      const mockModules = [
        createMockModule({
          name: 'Active Module',
          description: 'This module is active',
          isActive: true,
        }),
        createMockModule({
          name: 'Inactive Module',
          description: 'This module is inactive',
          isActive: false,
        }),
      ];

      mockModuleRepo.getAllModules.mockResolvedValue(mockModules);

      const result = await moduleService.getAllModules();

      expect(result).toHaveLength(2);
      expect(result[0].attributes.isActive).toBe(true);
      expect(result[1].attributes.isActive).toBe(false);
    });

    it('should return modules with null descriptions', async () => {
      const mockModules = [
        createMockModule({
          name: 'Module Without Description',
          description: null,
          isActive: true,
        }),
      ];

      mockModuleRepo.getAllModules.mockResolvedValue(mockModules);

      const result = await moduleService.getAllModules();

      expect(result).toHaveLength(1);
      expect(result[0].attributes.description).toBeNull();
    });

    it('should handle repository errors', async () => {
      const error = new Error('Database connection failed');
      mockModuleRepo.getAllModules.mockRejectedValue(error);

      await expect(moduleService.getAllModules()).rejects.toThrow('Database connection failed');
      expect(mockModuleRepo.getAllModules).toHaveBeenCalledTimes(1);
    });

    it('should return modules with proper entity structure', async () => {
      const mockModule = createMockModule({
        name: 'Test Module',
        description: 'Test description',
        isActive: true,
      });

      mockModuleRepo.getAllModules.mockResolvedValue([mockModule]);

      const result = await moduleService.getAllModules();

      expect(result[0]).toBeInstanceOf(Module);
      expect(result[0].attributes.name).toBe('Test Module');
      expect(result[0].attributes.description).toBe('Test description');
      expect(result[0].attributes.isActive).toBe(true);
      expect(result[0].id).toBeDefined();
      expect(result[0].createdAt).toBeDefined();
      expect(result[0].updatedAt).toBeDefined();
    });

    it('should handle large number of modules efficiently', async () => {
      const manyModules = Array.from({ length: 100 }, (_, i) =>
        createMockModule({
          name: `Module ${i + 1}`,
          description: `Description for module ${i + 1}`,
          isActive: i % 2 === 0, // Alternating active/inactive
        }),
      );

      mockModuleRepo.getAllModules.mockResolvedValue(manyModules);

      const startTime = Date.now();
      const result = await moduleService.getAllModules();
      const endTime = Date.now();

      expect(result).toHaveLength(100);
      expect(endTime - startTime).toBeLessThan(100); // Should be very fast for service layer
      expect(mockModuleRepo.getAllModules).toHaveBeenCalledTimes(1);
    });

    it('should maintain referential integrity of returned modules', async () => {
      const mockModule = createMockModule();
      mockModuleRepo.getAllModules.mockResolvedValue([mockModule]);

      const result = await moduleService.getAllModules();

      // Should return the same object reference
      expect(result[0]).toBe(mockModule);
    });
  });

  describe('getModuleById', () => {
    it('should return module when found by id', async () => {
      const moduleId = new UUID().attributes.value;
      const mockModule = createMockModule({
        name: 'Found Module',
        description: 'This module was found',
        isActive: true,
      });

      mockModuleRepo.getModuleById.mockResolvedValue(mockModule);

      const result = await moduleService.getModuleById(moduleId);

      expect(mockModuleRepo.getModuleById).toHaveBeenCalledTimes(1);
      expect(mockModuleRepo.getModuleById).toHaveBeenCalledWith(moduleId);
      expect(result).toBe(mockModule);
      expect(result?.attributes.name).toBe('Found Module');
    });

    it('should return null when module not found', async () => {
      const moduleId = new UUID().attributes.value;

      mockModuleRepo.getModuleById.mockResolvedValue(null);

      const result = await moduleService.getModuleById(moduleId);

      expect(mockModuleRepo.getModuleById).toHaveBeenCalledTimes(1);
      expect(mockModuleRepo.getModuleById).toHaveBeenCalledWith(moduleId);
      expect(result).toBeNull();
    });

    it('should handle different valid UUID formats', async () => {
      const moduleId = '550e8400-e29b-41d4-a716-446655440000';
      const mockModule = createMockModule();

      mockModuleRepo.getModuleById.mockResolvedValue(mockModule);

      const result = await moduleService.getModuleById(moduleId);

      expect(mockModuleRepo.getModuleById).toHaveBeenCalledWith(moduleId);
      expect(result).toBe(mockModule);
    });

    it('should return inactive modules when found by id', async () => {
      const moduleId = new UUID().attributes.value;
      const mockModule = createMockModule({
        name: 'Inactive Module',
        description: 'This module is inactive',
        isActive: false,
      });

      mockModuleRepo.getModuleById.mockResolvedValue(mockModule);

      const result = await moduleService.getModuleById(moduleId);

      expect(result).toBe(mockModule);
      expect(result?.attributes.isActive).toBe(false);
    });

    it('should return modules with null descriptions when found by id', async () => {
      const moduleId = new UUID().attributes.value;
      const mockModule = createMockModule({
        name: 'Module Without Description',
        description: null,
        isActive: true,
      });

      mockModuleRepo.getModuleById.mockResolvedValue(mockModule);

      const result = await moduleService.getModuleById(moduleId);

      expect(result).toBe(mockModule);
      expect(result?.attributes.description).toBeNull();
    });

    it('should handle repository errors', async () => {
      const moduleId = new UUID().attributes.value;
      const error = new Error('Database connection failed');

      mockModuleRepo.getModuleById.mockRejectedValue(error);

      await expect(moduleService.getModuleById(moduleId)).rejects.toThrow(
        'Database connection failed',
      );
      expect(mockModuleRepo.getModuleById).toHaveBeenCalledTimes(1);
      expect(mockModuleRepo.getModuleById).toHaveBeenCalledWith(moduleId);
    });

    it('should handle empty string as id parameter', async () => {
      const moduleId = '';

      mockModuleRepo.getModuleById.mockResolvedValue(null);

      const result = await moduleService.getModuleById(moduleId);

      expect(mockModuleRepo.getModuleById).toHaveBeenCalledWith(moduleId);
      expect(result).toBeNull();
    });

    it('should handle malformed UUID strings', async () => {
      const moduleId = 'invalid-uuid-format';

      mockModuleRepo.getModuleById.mockResolvedValue(null);

      const result = await moduleService.getModuleById(moduleId);

      expect(mockModuleRepo.getModuleById).toHaveBeenCalledWith(moduleId);
      expect(result).toBeNull();
    });

    it('should maintain referential integrity of returned module', async () => {
      const moduleId = new UUID().attributes.value;
      const mockModule = createMockModule();

      mockModuleRepo.getModuleById.mockResolvedValue(mockModule);

      const result = await moduleService.getModuleById(moduleId);

      // Should return the same object reference
      expect(result).toBe(mockModule);
    });

    it('should handle concurrent calls with same id', async () => {
      const moduleId = new UUID().attributes.value;
      const mockModule = createMockModule();

      mockModuleRepo.getModuleById.mockResolvedValue(mockModule);

      const promises = Array.from({ length: 5 }, async () => moduleService.getModuleById(moduleId));

      const results = await Promise.all(promises);

      expect(mockModuleRepo.getModuleById).toHaveBeenCalledTimes(5);
      results.forEach(result => {
        expect(result).toBe(mockModule);
      });
    });

    it('should handle concurrent calls with different ids', async () => {
      const moduleId1 = new UUID().attributes.value;
      const moduleId2 = new UUID().attributes.value;
      const mockModule1 = createMockModule({ name: 'Module 1' });
      const mockModule2 = createMockModule({ name: 'Module 2' });

      mockModuleRepo.getModuleById.mockImplementation(async (id: string) => {
        if (id === moduleId1) return Promise.resolve(mockModule1);
        if (id === moduleId2) return Promise.resolve(mockModule2);
        return Promise.resolve(null);
      });

      const [result1, result2] = await Promise.all([
        moduleService.getModuleById(moduleId1),
        moduleService.getModuleById(moduleId2),
      ]);

      expect(result1).toBe(mockModule1);
      expect(result2).toBe(mockModule2);
      expect(mockModuleRepo.getModuleById).toHaveBeenCalledTimes(2);
    });
  });

  describe('constructor', () => {
    it('should create instance with moduleRepo dependency', () => {
      const service = new ModuleService(mockModuleRepo);

      expect(service).toBeInstanceOf(ModuleService);
    });

    it('should handle null moduleRepo gracefully', () => {
      expect(() => new ModuleService(null as any)).not.toThrow();
    });
  });

  describe('integration behavior', () => {
    it('should work correctly when both methods are called in sequence', async () => {
      const moduleId = new UUID().attributes.value;
      const mockModules = [
        createMockModule({ name: 'Module 1' }),
        createMockModule({ name: 'Module 2' }),
      ];
      const specificModule = createMockModule({ name: 'Specific Module' });

      mockModuleRepo.getAllModules.mockResolvedValue(mockModules);
      mockModuleRepo.getModuleById.mockResolvedValue(specificModule);

      // First get all modules
      const allModules = await moduleService.getAllModules();

      // Then get a specific module
      const specificResult = await moduleService.getModuleById(moduleId);

      expect(allModules).toHaveLength(2);
      expect(specificResult).toBe(specificModule);
      expect(mockModuleRepo.getAllModules).toHaveBeenCalledTimes(1);
      expect(mockModuleRepo.getModuleById).toHaveBeenCalledTimes(1);
    });

    it('should handle mixed success and failure scenarios', async () => {
      const moduleId = new UUID().attributes.value;
      const mockModules = [createMockModule()];

      mockModuleRepo.getAllModules.mockResolvedValue(mockModules);
      mockModuleRepo.getModuleById.mockRejectedValue(new Error('Not found'));

      // First call should succeed
      const allModules = await moduleService.getAllModules();
      expect(allModules).toHaveLength(1);

      // Second call should fail
      await expect(moduleService.getModuleById(moduleId)).rejects.toThrow('Not found');
    });
  });
});
