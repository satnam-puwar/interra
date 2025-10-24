import type { MockedObject } from 'vitest';
import { describe, it, beforeEach, expect, vi } from 'vitest';
import { CommandTeamService } from './command-team.service';
import { CommandTeam } from '@domain/entities';
import type { CommandTeamAttributes } from '@domain/entities/command-team';
import type { ICommandTeamRepository } from '@domain/interfaces';
import { UUID } from '@intterra/shared-domain/value-objects';
import type { IAuthorizationService, Principal } from '@intterra/authz';

function createMockCommandTeam(
  overrides: Partial<
    CommandTeamAttributes & { id?: UUID; createdBy?: UUID; updatedBy?: UUID }
  > = {},
): CommandTeam {
  const {
    id: overrideId,
    createdBy: overrideCreatedBy,
    updatedBy: overrideUpdatedBy,
    ...attributeOverrides
  } = overrides;
  const commandTeamId = overrideId ?? new UUID();
  const createdBy = overrideCreatedBy ?? new UUID();
  const updatedBy = overrideUpdatedBy ?? new UUID();
  const tenantId = attributeOverrides.tenantId ?? new UUID();

  const attributes: CommandTeamAttributes = {
    tenantId,
    name: 'Test Command Team',
    description: 'Test Description',
    ...attributeOverrides,
  };

  return new CommandTeam(attributes, {
    id: commandTeamId,
    createdAt: new Date('2024-01-01T00:00:00.000Z'),
    updatedAt: new Date('2024-01-01T00:00:00.000Z'),
    createdBy: createdBy,
    updatedBy: updatedBy,
  });
}

function mockCommandTeamRepo(): MockedObject<ICommandTeamRepository> {
  return {
    getByTenantId: vi.fn(),
    getById: vi.fn(),
  };
}

function mockAuthzService(): MockedObject<IAuthorizationService> {
  return {
    enforceOrThrow: vi.fn(),
    can: vi.fn(),
  };
}

describe('CommandTeamService', () => {
  let commandTeamRepo: MockedObject<ICommandTeamRepository>;
  let authzService: MockedObject<IAuthorizationService>;
  let service: CommandTeamService;

  const validTenantId = new UUID('550e8400-e29b-41d4-a716-446655440001');
  const validUserId = new UUID('550e8400-e29b-41d4-a716-446655440002');

  const principal: Principal = {
    authenticated: true,
    userId: validUserId,
    tenantId: validTenantId,
  };

  beforeEach(() => {
    authzService = mockAuthzService();
    commandTeamRepo = mockCommandTeamRepo();
    service = new CommandTeamService(authzService, commandTeamRepo);
  });

  describe('getCommandTeams', () => {
    it('should return all command teams for a tenant successfully', async () => {
      const mockCommandTeams = [
        createMockCommandTeam({
          name: 'Alpha Team',
          description: 'First response team',
          tenantId: validTenantId,
        }),
        createMockCommandTeam({
          name: 'Bravo Team',
          description: 'Secondary response team',
          tenantId: validTenantId,
        }),
        createMockCommandTeam({
          name: 'Charlie Team',
          description: null,
          tenantId: validTenantId,
        }),
      ];

      commandTeamRepo.getByTenantId.mockResolvedValue(mockCommandTeams);

      const result = await service.getCommandTeams(validTenantId, principal);

      expect(result.commandTeams).toHaveLength(3);
      expect(result.commandTeams[0]).toEqual({
        id: mockCommandTeams[0].id,
        name: 'Alpha Team',
        description: 'First response team',
      });
      expect(result.commandTeams[1]).toEqual({
        id: mockCommandTeams[1].id,
        name: 'Bravo Team',
        description: 'Secondary response team',
      });
      expect(result.commandTeams[2]).toEqual({
        id: mockCommandTeams[2].id,
        name: 'Charlie Team',
        description: null,
      });

      expect(commandTeamRepo.getByTenantId).toHaveBeenCalledWith(validTenantId);
      expect(commandTeamRepo.getByTenantId).toHaveBeenCalledTimes(1);
    });

    it('should return empty array when no command teams exist for tenant', async () => {
      commandTeamRepo.getByTenantId.mockResolvedValue([]);

      const result = await service.getCommandTeams(validTenantId, principal);

      expect(result.commandTeams).toEqual([]);
      expect(result.commandTeams).toHaveLength(0);
      expect(commandTeamRepo.getByTenantId).toHaveBeenCalledWith(validTenantId);
    });

    it('should enforce authorization before fetching command teams', async () => {
      const mockCommandTeams = [
        createMockCommandTeam({
          name: 'Test Team',
          tenantId: validTenantId,
        }),
      ];

      commandTeamRepo.getByTenantId.mockResolvedValue(mockCommandTeams);

      await service.getCommandTeams(validTenantId, principal);

      expect(authzService.enforceOrThrow).toHaveBeenCalledWith(principal, 'command-team:read', {
        kind: 'command-team',
        tenant: validTenantId,
        service: 'incident-svc',
        uri: `tenant/${validTenantId.attributes.value}/command-team`,
      });

      expect(authzService.enforceOrThrow).toHaveBeenCalledTimes(1);
    });

    it('should handle repository failure', async () => {
      commandTeamRepo.getByTenantId.mockRejectedValue(new Error('Database connection failed'));

      await expect(service.getCommandTeams(validTenantId, principal)).rejects.toThrow(
        'Database connection failed',
      );

      expect(commandTeamRepo.getByTenantId).toHaveBeenCalledWith(validTenantId);
    });

    it('should handle authorization failure', async () => {
      authzService.enforceOrThrow.mockRejectedValue(new Error('Unauthorized'));

      await expect(service.getCommandTeams(validTenantId, principal)).rejects.toThrow(
        'Unauthorized',
      );

      expect(authzService.enforceOrThrow).toHaveBeenCalledTimes(1);
      expect(commandTeamRepo.getByTenantId).not.toHaveBeenCalled();
    });

    it('should return command teams with null descriptions', async () => {
      const mockCommandTeams = [
        createMockCommandTeam({
          name: 'Team With Description',
          description: 'This has a description',
          tenantId: validTenantId,
        }),
        createMockCommandTeam({
          name: 'Team Without Description',
          description: null,
          tenantId: validTenantId,
        }),
      ];

      commandTeamRepo.getByTenantId.mockResolvedValue(mockCommandTeams);

      const result = await service.getCommandTeams(validTenantId, principal);

      expect(result.commandTeams).toHaveLength(2);
      expect(result.commandTeams[0].description).toBe('This has a description');
      expect(result.commandTeams[1].description).toBeNull();
    });

    it('should handle command teams with special characters', async () => {
      const mockCommandTeams = [
        createMockCommandTeam({
          name: 'Team with "quotes" & <tags>',
          description: 'Special chars: @#$%^&*()_+{}|:"<>?',
          tenantId: validTenantId,
        }),
      ];

      commandTeamRepo.getByTenantId.mockResolvedValue(mockCommandTeams);

      const result = await service.getCommandTeams(validTenantId, principal);

      expect(result.commandTeams).toHaveLength(1);
      expect(result.commandTeams[0].name).toBe('Team with "quotes" & <tags>');
      expect(result.commandTeams[0].description).toBe('Special chars: @#$%^&*()_+{}|:"<>?');
    });

    it('should handle large number of command teams', async () => {
      const manyCommandTeams = Array(100)
        .fill(null)
        .map((_, index) =>
          createMockCommandTeam({
            name: `Team ${index + 1}`,
            description: `Description ${index + 1}`,
            tenantId: validTenantId,
          }),
        );

      commandTeamRepo.getByTenantId.mockResolvedValue(manyCommandTeams);

      const result = await service.getCommandTeams(validTenantId, principal);

      expect(result.commandTeams).toHaveLength(100);
      expect(result.commandTeams[0].name).toBe('Team 1');
      expect(result.commandTeams[99].name).toBe('Team 100');
      expect(commandTeamRepo.getByTenantId).toHaveBeenCalledTimes(1);
    });

    it('should preserve exact command team data', async () => {
      const commandTeamId = new UUID('550e8400-e29b-41d4-a716-446655440099');
      const mockCommandTeam = createMockCommandTeam({
        id: commandTeamId,
        name: 'Precise Team',
        description: 'Exact description',
        tenantId: validTenantId,
      });

      commandTeamRepo.getByTenantId.mockResolvedValue([mockCommandTeam]);

      const result = await service.getCommandTeams(validTenantId, principal);

      expect(result.commandTeams).toHaveLength(1);
      const [returnedTeam] = result.commandTeams;

      expect(returnedTeam.id).toBe(commandTeamId);
      expect(returnedTeam.name).toBe('Precise Team');
      expect(returnedTeam.description).toBe('Exact description');
    });

    it('should handle concurrent calls for same tenant', async () => {
      const mockCommandTeams = [createMockCommandTeam({ tenantId: validTenantId })];

      commandTeamRepo.getByTenantId.mockResolvedValue(mockCommandTeams);

      const [result1, result2] = await Promise.all([
        service.getCommandTeams(validTenantId, principal),
        service.getCommandTeams(validTenantId, principal),
      ]);

      expect(result1.commandTeams).toHaveLength(1);
      expect(result2.commandTeams).toHaveLength(1);
      expect(commandTeamRepo.getByTenantId).toHaveBeenCalledTimes(2);
      expect(commandTeamRepo.getByTenantId).toHaveBeenCalledWith(validTenantId);
    });

    it('should handle calls for different tenants', async () => {
      const tenant1Id = new UUID('550e8400-e29b-41d4-a716-446655440001');
      const tenant2Id = new UUID('550e8400-e29b-41d4-a716-446655440002');

      const tenant1Teams = [createMockCommandTeam({ tenantId: tenant1Id, name: 'Tenant 1 Team' })];
      const tenant2Teams = [createMockCommandTeam({ tenantId: tenant2Id, name: 'Tenant 2 Team' })];

      commandTeamRepo.getByTenantId
        .mockResolvedValueOnce(tenant1Teams)
        .mockResolvedValueOnce(tenant2Teams);

      const principal1 = { ...principal, tenantId: tenant1Id };
      const principal2 = { ...principal, tenantId: tenant2Id };

      const result1 = await service.getCommandTeams(tenant1Id, principal1);
      const result2 = await service.getCommandTeams(tenant2Id, principal2);

      expect(result1.commandTeams[0].name).toBe('Tenant 1 Team');
      expect(result2.commandTeams[0].name).toBe('Tenant 2 Team');
      expect(commandTeamRepo.getByTenantId).toHaveBeenCalledTimes(2);
      expect(commandTeamRepo.getByTenantId).toHaveBeenCalledWith(tenant1Id);
      expect(commandTeamRepo.getByTenantId).toHaveBeenCalledWith(tenant2Id);
    });

    it('should not modify or transform the returned command team entities', async () => {
      const originalCommandTeams = [
        createMockCommandTeam({ name: 'Original Team 1', tenantId: validTenantId }),
        createMockCommandTeam({ name: 'Original Team 2', tenantId: validTenantId }),
      ];

      commandTeamRepo.getByTenantId.mockResolvedValue(originalCommandTeams);

      const result = await service.getCommandTeams(validTenantId, principal);

      expect(result.commandTeams).toHaveLength(2);
      expect(result.commandTeams[0].name).toBe('Original Team 1');
      expect(result.commandTeams[1].name).toBe('Original Team 2');
    });

    it('should handle empty string descriptions', async () => {
      const mockCommandTeam = createMockCommandTeam({
        name: 'Team with Empty Description',
        description: '',
        tenantId: validTenantId,
      });

      commandTeamRepo.getByTenantId.mockResolvedValue([mockCommandTeam]);

      const result = await service.getCommandTeams(validTenantId, principal);

      expect(result.commandTeams).toHaveLength(1);
      expect(result.commandTeams[0].description).toBe('');
    });

    it('should pass correct parameters to repository method', async () => {
      commandTeamRepo.getByTenantId.mockResolvedValue([]);

      await service.getCommandTeams(validTenantId, principal);

      expect(commandTeamRepo.getByTenantId).toHaveBeenCalledTimes(1);
      expect(commandTeamRepo.getByTenantId).toHaveBeenCalledWith(validTenantId);
    });

    it('should call repository and authorization in correct sequence', async () => {
      const mockCommandTeams = [createMockCommandTeam({ tenantId: validTenantId })];
      commandTeamRepo.getByTenantId.mockResolvedValue(mockCommandTeams);

      await service.getCommandTeams(validTenantId, principal);

      expect(authzService.enforceOrThrow).toHaveBeenCalledBefore(
        commandTeamRepo.getByTenantId as any,
      );
    });

    it('should extract tenantId from principal correctly', async () => {
      commandTeamRepo.getByTenantId.mockResolvedValue([]);

      const result = await service.getCommandTeams(validTenantId, principal);

      expect(result.commandTeams).toEqual([]);
      expect(commandTeamRepo.getByTenantId).toHaveBeenCalledWith(validTenantId);
    });

    it('should return consistent data structure', async () => {
      const mockCommandTeams = [
        createMockCommandTeam({
          name: 'Consistent Team',
          description: 'Consistent description',
          tenantId: validTenantId,
        }),
      ];

      commandTeamRepo.getByTenantId.mockResolvedValue(mockCommandTeams);

      const result = await service.getCommandTeams(validTenantId, principal);

      expect(result).toHaveProperty('commandTeams');
      expect(Array.isArray(result.commandTeams)).toBe(true);
      expect(result.commandTeams[0]).toHaveProperty('id');
      expect(result.commandTeams[0]).toHaveProperty('name');
      expect(result.commandTeams[0]).toHaveProperty('description');
      expect(result.commandTeams[0].id).toBeInstanceOf(UUID);
      expect(typeof result.commandTeams[0].name).toBe('string');
    });

    it('should handle repository returning entities with different tenant IDs', async () => {
      const differentTenantId = new UUID('550e8400-e29b-41d4-a716-446655440099');
      const mockCommandTeams = [
        createMockCommandTeam({
          name: 'Team from different tenant',
          tenantId: differentTenantId,
        }),
      ];

      commandTeamRepo.getByTenantId.mockResolvedValue(mockCommandTeams);

      const result = await service.getCommandTeams(differentTenantId, principal);

      expect(result.commandTeams).toHaveLength(1);
      expect(result.commandTeams[0].name).toBe('Team from different tenant');
    });
  });

  describe('error handling and edge cases', () => {
    it('should handle repository method throwing unexpected errors', async () => {
      commandTeamRepo.getByTenantId.mockRejectedValue(new TypeError('Unexpected error'));

      await expect(service.getCommandTeams(validTenantId, principal)).rejects.toThrow(
        'Unexpected error',
      );

      expect(commandTeamRepo.getByTenantId).toHaveBeenCalledWith(validTenantId);
    });

    it('should handle authorization service throwing unexpected errors', async () => {
      authzService.enforceOrThrow.mockRejectedValue(new TypeError('Auth service error'));

      await expect(service.getCommandTeams(validTenantId, principal)).rejects.toThrow(
        'Auth service error',
      );

      expect(authzService.enforceOrThrow).toHaveBeenCalledTimes(1);
      expect(commandTeamRepo.getByTenantId).not.toHaveBeenCalled();
    });
  });
});
