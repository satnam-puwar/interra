import { describe, it, expect, afterAll, beforeEach, afterEach, beforeAll } from 'vitest';
import { Kysely, PostgresDialect, CamelCasePlugin } from 'kysely';
import { Pool } from 'pg';
import type { IncidentDatabase } from '@infrastructure/database/database';
import { UUID } from '@intterra/shared-domain/value-objects';
import { CommandTeam } from '@domain/entities';
import type { CommandTeamAttributes } from '@domain/entities/command-team';
import { setupDatabaseSnapshot } from '../database/db-testcontainer';
import { PgCommandTeamRepo } from './pg-command-team-repo';

describe('PgCommandTeamRepo', () => {
  let db: Kysely<IncidentDatabase>;
  let commandTeamRepo: PgCommandTeamRepo;
  let snapshot: Awaited<ReturnType<typeof setupDatabaseSnapshot>>;
  let pgContainer: Awaited<ReturnType<typeof setupDatabaseSnapshot>>['pgContainer'];

  beforeAll(async () => {
    snapshot = await setupDatabaseSnapshot();
    ({ pgContainer } = snapshot);
  }, 60000);

  const systemUserId = 'f47ac10b-58cc-4372-a567-0e02b2c3d479';
  const testTenantId = 'f47ac10b-58cc-4372-a567-0e02b2c3d480';

  afterAll(async () => {
    await pgContainer.stop();
  });

  afterEach(async () => {
    await db.destroy();
  });

  beforeEach(async () => {
    await pgContainer.restoreSnapshot();
    db = new Kysely<IncidentDatabase>({
      dialect: new PostgresDialect({
        pool: new Pool(snapshot.connectionConfig),
      }),
      plugins: [new CamelCasePlugin()],
    });
    commandTeamRepo = new PgCommandTeamRepo(db);
  });

  function createMockCommandTeam(overrides?: Partial<CommandTeamAttributes>): CommandTeam {
    const tenantId = overrides?.tenantId ?? new UUID(testTenantId);
    return CommandTeam.create(
      {
        tenantId: tenantId,
        name: 'Test Command Team',
        description: 'Test command team description',
        ...overrides,
      },
      new UUID(systemUserId),
      new UUID(systemUserId),
    );
  }

  describe('getByTenantId', () => {
    it('should return all command teams for a tenant', async () => {
      const commandTeam1 = createMockCommandTeam({
        name: 'Alpha Team',
        description: 'First response team',
      });
      const commandTeam2 = createMockCommandTeam({
        name: 'Bravo Team',
        description: 'Secondary response team',
      });

      await db
        .insertInto('core.command_teams')
        .values([
          {
            id: commandTeam1.id.attributes.value,
            tenantId: testTenantId,
            name: commandTeam1.attributes.name,
            description: commandTeam1.attributes.description,
            createdBy: systemUserId,
            createdAt: commandTeam1.createdAt,
            updatedBy: systemUserId,
            updatedAt: commandTeam1.updatedAt,
          },
          {
            id: commandTeam2.id.attributes.value,
            tenantId: testTenantId,
            name: commandTeam2.attributes.name,
            description: commandTeam2.attributes.description,
            createdBy: systemUserId,
            createdAt: commandTeam2.createdAt,
            updatedBy: systemUserId,
            updatedAt: commandTeam2.updatedAt,
          },
        ])
        .execute();

      const result = await commandTeamRepo.getByTenantId(new UUID(testTenantId));

      expect(result).toHaveLength(2);
      expect(result.every(commandTeam => commandTeam instanceof CommandTeam)).toBe(true);

      result.forEach(commandTeam => {
        expect(commandTeam.attributes.tenantId.attributes.value).toBe(testTenantId);
      });

      const names = result.map(ct => ct.attributes.name);
      expect(names).toContain('Alpha Team');
      expect(names).toContain('Bravo Team');
    });

    it('should return empty array when no command teams exist for tenant', async () => {
      const emptyTenantId = 'f47ac10b-58cc-4372-a567-0e02b2c3d499';
      const result = await commandTeamRepo.getByTenantId(new UUID(emptyTenantId));

      expect(result).toHaveLength(0);
      expect(Array.isArray(result)).toBe(true);
    });

    it('should exclude soft-deleted command teams', async () => {
      const activeCommandTeam = createMockCommandTeam({
        name: 'Active Team',
      });

      const deletedCommandTeam = createMockCommandTeam({
        name: 'Deleted Team',
      });

      await db
        .insertInto('core.command_teams')
        .values({
          id: activeCommandTeam.id.attributes.value,
          tenantId: testTenantId,
          name: activeCommandTeam.attributes.name,
          description: activeCommandTeam.attributes.description,
          createdBy: systemUserId,
          createdAt: activeCommandTeam.createdAt,
          updatedBy: systemUserId,
          updatedAt: activeCommandTeam.updatedAt,
        })
        .execute();

      await db
        .insertInto('core.command_teams')
        .values({
          id: deletedCommandTeam.id.attributes.value,
          tenantId: testTenantId,
          name: deletedCommandTeam.attributes.name,
          description: deletedCommandTeam.attributes.description,
          createdBy: systemUserId,
          createdAt: deletedCommandTeam.createdAt,
          updatedBy: systemUserId,
          updatedAt: deletedCommandTeam.updatedAt,
          deletedAt: new Date(),
        })
        .execute();

      const result = await commandTeamRepo.getByTenantId(new UUID(testTenantId));

      expect(result).toHaveLength(1);
      expect(result[0].attributes.name).toBe('Active Team');
    });

    it('should return command teams with null and non-null descriptions', async () => {
      const teamWithDescription = createMockCommandTeam({
        name: 'Team With Description',
        description: 'This has a description',
      });

      const teamWithoutDescription = createMockCommandTeam({
        name: 'Team Without Description',
        description: null,
      });

      await db
        .insertInto('core.command_teams')
        .values([
          {
            id: teamWithDescription.id.attributes.value,
            tenantId: testTenantId,
            name: teamWithDescription.attributes.name,
            description: teamWithDescription.attributes.description,
            createdBy: systemUserId,
            createdAt: teamWithDescription.createdAt,
            updatedBy: systemUserId,
            updatedAt: teamWithDescription.updatedAt,
          },
          {
            id: teamWithoutDescription.id.attributes.value,
            tenantId: testTenantId,
            name: teamWithoutDescription.attributes.name,
            description: teamWithoutDescription.attributes.description,
            createdBy: systemUserId,
            createdAt: teamWithoutDescription.createdAt,
            updatedBy: systemUserId,
            updatedAt: teamWithoutDescription.updatedAt,
          },
        ])
        .execute();

      const result = await commandTeamRepo.getByTenantId(new UUID(testTenantId));

      expect(result).toHaveLength(2);

      const withDesc = result.find(ct => ct.attributes.name === 'Team With Description');
      const withoutDesc = result.find(ct => ct.attributes.name === 'Team Without Description');

      expect(withDesc?.attributes.description).toBe('This has a description');
      expect(withoutDesc?.attributes.description).toBeNull();
    });

    it('should not return command teams from other tenants', async () => {
      const secondTenantId = 'f47ac10b-58cc-4372-a567-0e02b2c3d482';

      const tenant1Team = createMockCommandTeam({
        name: 'Tenant 1 Team',
        tenantId: new UUID(testTenantId),
      });

      const tenant2Team = createMockCommandTeam({
        name: 'Tenant 2 Team',
        tenantId: new UUID(secondTenantId),
      });

      await db
        .insertInto('core.command_teams')
        .values([
          {
            id: tenant1Team.id.attributes.value,
            tenantId: testTenantId,
            name: tenant1Team.attributes.name,
            description: tenant1Team.attributes.description,
            createdBy: systemUserId,
            createdAt: tenant1Team.createdAt,
            updatedBy: systemUserId,
            updatedAt: tenant1Team.updatedAt,
          },
          {
            id: tenant2Team.id.attributes.value,
            tenantId: secondTenantId,
            name: tenant2Team.attributes.name,
            description: tenant2Team.attributes.description,
            createdBy: systemUserId,
            createdAt: tenant2Team.createdAt,
            updatedBy: systemUserId,
            updatedAt: tenant2Team.updatedAt,
          },
        ])
        .execute();

      const tenant1Results = await commandTeamRepo.getByTenantId(new UUID(testTenantId));
      expect(tenant1Results).toHaveLength(1);
      expect(tenant1Results[0].attributes.name).toBe('Tenant 1 Team');
      expect(tenant1Results[0].attributes.tenantId.attributes.value).toBe(testTenantId);

      const tenant2Results = await commandTeamRepo.getByTenantId(new UUID(secondTenantId));
      expect(tenant2Results).toHaveLength(1);
      expect(tenant2Results[0].attributes.name).toBe('Tenant 2 Team');
      expect(tenant2Results[0].attributes.tenantId.attributes.value).toBe(secondTenantId);
    });

    it('should return command teams ordered by name ascending', async () => {
      const teamC = createMockCommandTeam({ name: 'C Team' });
      const teamA = createMockCommandTeam({ name: 'A Team' });
      const teamB = createMockCommandTeam({ name: 'B Team' });

      await db
        .insertInto('core.command_teams')
        .values([
          {
            id: teamC.id.attributes.value,
            tenantId: testTenantId,
            name: teamC.attributes.name,
            description: teamC.attributes.description,
            createdBy: systemUserId,
            createdAt: teamC.createdAt,
            updatedBy: systemUserId,
            updatedAt: teamC.updatedAt,
          },
          {
            id: teamA.id.attributes.value,
            tenantId: testTenantId,
            name: teamA.attributes.name,
            description: teamA.attributes.description,
            createdBy: systemUserId,
            createdAt: teamA.createdAt,
            updatedBy: systemUserId,
            updatedAt: teamA.updatedAt,
          },
          {
            id: teamB.id.attributes.value,
            tenantId: testTenantId,
            name: teamB.attributes.name,
            description: teamB.attributes.description,
            createdBy: systemUserId,
            createdAt: teamB.createdAt,
            updatedBy: systemUserId,
            updatedAt: teamB.updatedAt,
          },
        ])
        .execute();

      const result = await commandTeamRepo.getByTenantId(new UUID(testTenantId));

      expect(result).toHaveLength(3);
      expect(result[0].attributes.name).toBe('A Team');
      expect(result[1].attributes.name).toBe('B Team');
      expect(result[2].attributes.name).toBe('C Team');
    });

    it('should return command teams with proper entity structure', async () => {
      const commandTeam = createMockCommandTeam({
        name: 'Structure Test Team',
        description: 'Testing complete structure',
      });

      await db
        .insertInto('core.command_teams')
        .values({
          id: commandTeam.id.attributes.value,
          tenantId: testTenantId,
          name: commandTeam.attributes.name,
          description: commandTeam.attributes.description,
          createdBy: systemUserId,
          createdAt: commandTeam.createdAt,
          updatedBy: systemUserId,
          updatedAt: commandTeam.updatedAt,
        })
        .execute();

      const result = await commandTeamRepo.getByTenantId(new UUID(testTenantId));

      expect(result).toHaveLength(1);
      const [returnedTeam] = result;

      expect(returnedTeam).toBeInstanceOf(CommandTeam);
      expect(returnedTeam.id).toBeInstanceOf(UUID);
      expect(returnedTeam.createdAt).toBeInstanceOf(Date);
      expect(returnedTeam.updatedAt).toBeInstanceOf(Date);
      expect(returnedTeam.createdBy).toBeInstanceOf(UUID);
      expect(returnedTeam.updatedBy).toBeInstanceOf(UUID);

      expect(returnedTeam.attributes.name).toBe('Structure Test Team');
      expect(returnedTeam.attributes.description).toBe('Testing complete structure');
      expect(returnedTeam.attributes.tenantId).toBeInstanceOf(UUID);
      expect(returnedTeam.attributes.tenantId.attributes.value).toBe(testTenantId);
    });

    it('should handle command teams with special characters', async () => {
      const specialTeam = createMockCommandTeam({
        name: 'Team with "quotes" & <tags>',
        description: 'Special chars: @#$%^&*()_+{}|:"<>?',
      });

      await db
        .insertInto('core.command_teams')
        .values({
          id: specialTeam.id.attributes.value,
          tenantId: testTenantId,
          name: specialTeam.attributes.name,
          description: specialTeam.attributes.description,
          createdBy: systemUserId,
          createdAt: specialTeam.createdAt,
          updatedBy: systemUserId,
          updatedAt: specialTeam.updatedAt,
        })
        .execute();

      const result = await commandTeamRepo.getByTenantId(new UUID(testTenantId));

      expect(result).toHaveLength(1);
      expect(result[0].attributes.name).toBe('Team with "quotes" & <tags>');
      expect(result[0].attributes.description).toBe('Special chars: @#$%^&*()_+{}|:"<>?');
    });

    it('should handle large number of command teams', async () => {
      const commandTeamPromises = Array(25)
        .fill(null)
        .map(async (_, index) => {
          const commandTeam = createMockCommandTeam({
            name: `Team ${index + 1}`,
            description: `Description for team ${index + 1}`,
          });

          await db
            .insertInto('core.command_teams')
            .values({
              id: commandTeam.id.attributes.value,
              tenantId: testTenantId,
              name: commandTeam.attributes.name,
              description: commandTeam.attributes.description,
              createdBy: systemUserId,
              createdAt: commandTeam.createdAt,
              updatedBy: systemUserId,
              updatedAt: commandTeam.updatedAt,
            })
            .execute();
        });

      await Promise.all(commandTeamPromises);

      const result = await commandTeamRepo.getByTenantId(new UUID(testTenantId));

      expect(result).toHaveLength(25);
      result.forEach(commandTeam => {
        expect(commandTeam.attributes.tenantId.attributes.value).toBe(testTenantId);
        expect(commandTeam.attributes.name).toMatch(/^Team \d+$/);
      });
    });

    it('should handle concurrent calls for same tenant', async () => {
      const commandTeam = createMockCommandTeam({
        name: 'Concurrent Test Team',
      });

      await db
        .insertInto('core.command_teams')
        .values({
          id: commandTeam.id.attributes.value,
          tenantId: testTenantId,
          name: commandTeam.attributes.name,
          description: commandTeam.attributes.description,
          createdBy: systemUserId,
          createdAt: commandTeam.createdAt,
          updatedBy: systemUserId,
          updatedAt: commandTeam.updatedAt,
        })
        .execute();

      const [result1, result2, result3] = await Promise.all([
        commandTeamRepo.getByTenantId(new UUID(testTenantId)),
        commandTeamRepo.getByTenantId(new UUID(testTenantId)),
        commandTeamRepo.getByTenantId(new UUID(testTenantId)),
      ]);

      expect(result1).toHaveLength(1);
      expect(result2).toHaveLength(1);
      expect(result3).toHaveLength(1);

      const id1 = result1[0].id.attributes.value;
      const id2 = result2[0].id.attributes.value;
      const id3 = result3[0].id.attributes.value;

      expect(id1).toBe(id2);
      expect(id2).toBe(id3);
    });

    it('should handle non-existent tenant ID gracefully', async () => {
      const nonExistentTenantId = 'f47ac10b-58cc-4372-a567-0e02b2c3d999';
      const result = await commandTeamRepo.getByTenantId(new UUID(nonExistentTenantId));

      expect(result).toHaveLength(0);
      expect(Array.isArray(result)).toBe(true);
    });
  });

  describe('reconstruction functions', () => {
    it('should properly reconstruct CommandTeam entities from database data', async () => {
      const commandTeam = createMockCommandTeam({
        name: 'Reconstruction Test',
        description: 'Testing entity reconstruction',
      });

      await db
        .insertInto('core.command_teams')
        .values({
          id: commandTeam.id.attributes.value,
          tenantId: testTenantId,
          name: commandTeam.attributes.name,
          description: commandTeam.attributes.description,
          createdBy: systemUserId,
          createdAt: commandTeam.createdAt,
          updatedBy: systemUserId,
          updatedAt: commandTeam.updatedAt,
        })
        .execute();

      const rawData = await db
        .selectFrom('core.command_teams')
        .where('id', '=', commandTeam.id.attributes.value)
        .selectAll()
        .executeTakeFirst();

      expect(rawData).not.toBeNull();

      const result = await commandTeamRepo.getByTenantId(new UUID(testTenantId));
      const [foundTeam] = result;

      expect(foundTeam).toBeInstanceOf(CommandTeam);
      expect(foundTeam.attributes.name).toBe('Reconstruction Test');
      expect(foundTeam.attributes.description).toBe('Testing entity reconstruction');
      expect(foundTeam.createdAt).toBeInstanceOf(Date);
      expect(foundTeam.updatedAt).toBeInstanceOf(Date);
    });
  });

  describe('getById', () => {
    it('should return command team details when found', async () => {
      const commandTeam = createMockCommandTeam({
        name: 'Alpha Team',
        description: 'Primary response team',
      });

      await db
        .insertInto('core.command_teams')
        .values({
          id: commandTeam.id.attributes.value,
          tenantId: testTenantId,
          name: commandTeam.attributes.name,
          description: commandTeam.attributes.description,
          createdBy: systemUserId,
          createdAt: commandTeam.createdAt,
          updatedBy: systemUserId,
          updatedAt: commandTeam.updatedAt,
        })
        .execute();

      const result = await commandTeamRepo.getById(commandTeam.id, new UUID(testTenantId));

      expect(result).not.toBeNull();
      expect(result?.id).toBeInstanceOf(UUID);
      expect(result?.id.attributes.value).toBe(commandTeam.id.attributes.value);
      expect(result?.name).toBe('Alpha Team');
      expect(result?.description).toBe('Primary response team');
      expect(result?.tenantId).toBeInstanceOf(UUID);
      expect(result?.tenantId.attributes.value).toBe(testTenantId);
    });

    it('should return null when command team not found', async () => {
      const nonExistentId = new UUID('f47ac10b-58cc-4372-a567-0e02b2c3d999');
      const result = await commandTeamRepo.getById(nonExistentId, new UUID(testTenantId));

      expect(result).toBeNull();
    });

    it('should filter by tenant ID', async () => {
      const otherTenantId = 'd47ac10b-58cc-4372-a567-0e02b2c3d492';
      const commandTeam = createMockCommandTeam({
        name: 'Test Team',
        description: 'Test description',
      });

      await db
        .insertInto('core.command_teams')
        .values({
          id: commandTeam.id.attributes.value,
          tenantId: testTenantId,
          name: commandTeam.attributes.name,
          description: commandTeam.attributes.description,
          createdBy: systemUserId,
          createdAt: commandTeam.createdAt,
          updatedBy: systemUserId,
          updatedAt: commandTeam.updatedAt,
        })
        .execute();

      const result = await commandTeamRepo.getById(commandTeam.id, new UUID(otherTenantId));

      expect(result).toBeNull();
    });

    it('should exclude soft-deleted command teams', async () => {
      const commandTeam = createMockCommandTeam({
        name: 'Deleted Team',
        description: 'This team is soft-deleted',
      });

      await db
        .insertInto('core.command_teams')
        .values({
          id: commandTeam.id.attributes.value,
          tenantId: testTenantId,
          name: commandTeam.attributes.name,
          description: commandTeam.attributes.description,
          createdBy: systemUserId,
          createdAt: commandTeam.createdAt,
          updatedBy: systemUserId,
          updatedAt: commandTeam.updatedAt,
          deletedAt: new Date(),
        })
        .execute();

      const result = await commandTeamRepo.getById(commandTeam.id, new UUID(testTenantId));

      expect(result).toBeNull();
    });

    it('should return CommandTeamDetails structure not full entity', async () => {
      const commandTeam = createMockCommandTeam({
        name: 'Details Test Team',
        description: 'Testing details structure',
      });

      await db
        .insertInto('core.command_teams')
        .values({
          id: commandTeam.id.attributes.value,
          tenantId: testTenantId,
          name: commandTeam.attributes.name,
          description: commandTeam.attributes.description,
          createdBy: systemUserId,
          createdAt: commandTeam.createdAt,
          updatedBy: systemUserId,
          updatedAt: commandTeam.updatedAt,
        })
        .execute();

      const result = await commandTeamRepo.getById(commandTeam.id, new UUID(testTenantId));

      expect(result).not.toBeNull();
      expect(result).toHaveProperty('id');
      expect(result).toHaveProperty('name');
      expect(result).toHaveProperty('description');
      expect(result).toHaveProperty('tenantId');
      expect(result).not.toHaveProperty('createdAt');
      expect(result).not.toHaveProperty('updatedAt');
      expect(result).not.toHaveProperty('createdBy');
    });

    it('should handle command teams with null description', async () => {
      const commandTeam = createMockCommandTeam({
        name: 'No Description Team',
        description: null,
      });

      await db
        .insertInto('core.command_teams')
        .values({
          id: commandTeam.id.attributes.value,
          tenantId: testTenantId,
          name: commandTeam.attributes.name,
          description: commandTeam.attributes.description,
          createdBy: systemUserId,
          createdAt: commandTeam.createdAt,
          updatedBy: systemUserId,
          updatedAt: commandTeam.updatedAt,
        })
        .execute();

      const result = await commandTeamRepo.getById(commandTeam.id, new UUID(testTenantId));

      expect(result).not.toBeNull();
      expect(result?.name).toBe('No Description Team');
      expect(result?.description).toBeNull();
    });

    it('should return null when tenant ID does not match', async () => {
      const secondTenantId = 'f47ac10b-58cc-4372-a567-0e02b2c3d482';
      const commandTeam = createMockCommandTeam({
        name: 'Tenant 1 Team',
        tenantId: new UUID(testTenantId),
      });

      await db
        .insertInto('core.command_teams')
        .values({
          id: commandTeam.id.attributes.value,
          tenantId: testTenantId,
          name: commandTeam.attributes.name,
          description: commandTeam.attributes.description,
          createdBy: systemUserId,
          createdAt: commandTeam.createdAt,
          updatedBy: systemUserId,
          updatedAt: commandTeam.updatedAt,
        })
        .execute();

      const result = await commandTeamRepo.getById(commandTeam.id, new UUID(secondTenantId));

      expect(result).toBeNull();
    });

    it('should handle command teams with special characters', async () => {
      const commandTeam = createMockCommandTeam({
        name: 'Team with "quotes" & <tags>',
        description: 'Special chars: @#$%^&*()_+{}|:"<>?',
      });

      await db
        .insertInto('core.command_teams')
        .values({
          id: commandTeam.id.attributes.value,
          tenantId: testTenantId,
          name: commandTeam.attributes.name,
          description: commandTeam.attributes.description,
          createdBy: systemUserId,
          createdAt: commandTeam.createdAt,
          updatedBy: systemUserId,
          updatedAt: commandTeam.updatedAt,
        })
        .execute();

      const result = await commandTeamRepo.getById(commandTeam.id, new UUID(testTenantId));

      expect(result).not.toBeNull();
      expect(result?.name).toBe('Team with "quotes" & <tags>');
      expect(result?.description).toBe('Special chars: @#$%^&*()_+{}|:"<>?');
    });

    it('should return consistent results for repeated calls', async () => {
      const commandTeam = createMockCommandTeam({
        name: 'Consistency Test Team',
        description: 'Testing consistency',
      });

      await db
        .insertInto('core.command_teams')
        .values({
          id: commandTeam.id.attributes.value,
          tenantId: testTenantId,
          name: commandTeam.attributes.name,
          description: commandTeam.attributes.description,
          createdBy: systemUserId,
          createdAt: commandTeam.createdAt,
          updatedBy: systemUserId,
          updatedAt: commandTeam.updatedAt,
        })
        .execute();

      const result1 = await commandTeamRepo.getById(commandTeam.id, new UUID(testTenantId));
      const result2 = await commandTeamRepo.getById(commandTeam.id, new UUID(testTenantId));

      expect(result1).not.toBeNull();
      expect(result2).not.toBeNull();
      expect(result1?.id.attributes.value).toBe(result2?.id.attributes.value);
      expect(result1?.name).toBe(result2?.name);
      expect(result1?.description).toBe(result2?.description);
    });

    it('should handle concurrent calls for same command team', async () => {
      const commandTeam = createMockCommandTeam({
        name: 'Concurrent Test Team',
        description: 'Testing concurrency',
      });

      await db
        .insertInto('core.command_teams')
        .values({
          id: commandTeam.id.attributes.value,
          tenantId: testTenantId,
          name: commandTeam.attributes.name,
          description: commandTeam.attributes.description,
          createdBy: systemUserId,
          createdAt: commandTeam.createdAt,
          updatedBy: systemUserId,
          updatedAt: commandTeam.updatedAt,
        })
        .execute();

      const [result1, result2, result3] = await Promise.all([
        commandTeamRepo.getById(commandTeam.id, new UUID(testTenantId)),
        commandTeamRepo.getById(commandTeam.id, new UUID(testTenantId)),
        commandTeamRepo.getById(commandTeam.id, new UUID(testTenantId)),
      ]);

      expect(result1).not.toBeNull();
      expect(result2).not.toBeNull();
      expect(result3).not.toBeNull();

      expect(result1?.id.attributes.value).toBe(result2?.id.attributes.value);
      expect(result2?.id.attributes.value).toBe(result3?.id.attributes.value);
    });
  });
});
