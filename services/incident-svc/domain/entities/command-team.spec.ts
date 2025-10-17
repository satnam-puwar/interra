import { describe, it, expect } from 'vitest';
import { CommandTeam } from './command-team';
import { UUID } from '@intterra/shared-domain/value-objects';
import { BadValueError } from '@intterra/errors';

describe('CommandTeam Entity', () => {
  const tenantId = new UUID();
  const userId = new UUID();

  describe('create', () => {
    it('should create a command team with required fields', () => {
      const commandTeam = CommandTeam.create(
        {
          tenantId,
          name: 'Incident Command Team Alpha',
        },
        userId,
        userId,
      );

      expect(commandTeam).toBeInstanceOf(CommandTeam);
      expect(commandTeam.attributes.tenantId).toBe(tenantId);
      expect(commandTeam.attributes.name).toBe('Incident Command Team Alpha');
      expect(commandTeam.attributes.description).toBeNull();
      expect(commandTeam.createdBy).toBe(userId);
      expect(commandTeam.updatedBy).toBe(userId);
    });

    it('should create a command team with description', () => {
      const commandTeam = CommandTeam.create(
        {
          tenantId,
          name: 'Incident Command Team Alpha',
          description: 'Primary incident command team',
        },
        userId,
        userId,
      );

      expect(commandTeam.attributes.name).toBe('Incident Command Team Alpha');
      expect(commandTeam.attributes.description).toBe('Primary incident command team');
    });

    it('should trim command team name', () => {
      const commandTeam = CommandTeam.create(
        {
          tenantId,
          name: '  Incident Command Team Alpha  ',
        },
        userId,
        userId,
      );

      expect(commandTeam.attributes.name).toBe('Incident Command Team Alpha');
    });

    it('should handle null description', () => {
      const commandTeam = CommandTeam.create(
        {
          tenantId,
          name: 'Incident Command Team Alpha',
          description: null,
        },
        userId,
        userId,
      );

      expect(commandTeam.attributes.description).toBeNull();
    });

    it('should throw error when name is empty', () => {
      expect(() =>
        CommandTeam.create(
          {
            tenantId,
            name: '',
          },
          userId,
          userId,
        ),
      ).toThrow(BadValueError);
      expect(() =>
        CommandTeam.create(
          {
            tenantId,
            name: '',
          },
          userId,
          userId,
        ),
      ).toThrow('Command team name cannot be empty');
    });

    it('should throw error when name is only whitespace', () => {
      expect(() =>
        CommandTeam.create(
          {
            tenantId,
            name: '   ',
          },
          userId,
          userId,
        ),
      ).toThrow(BadValueError);
    });
  });

  describe('updateName', () => {
    it('should update command team name', () => {
      const commandTeam = CommandTeam.create(
        {
          tenantId,
          name: 'Old Name',
        },
        userId,
        userId,
      );

      const oldUpdatedAt = commandTeam.updatedAt;
      commandTeam.updateName('New Name', userId);

      expect(commandTeam.attributes.name).toBe('New Name');
      expect(commandTeam.updatedAt.getTime()).toBeGreaterThanOrEqual(oldUpdatedAt.getTime());
      expect(commandTeam.updatedBy).toBe(userId);
    });

    it('should trim new name', () => {
      const commandTeam = CommandTeam.create(
        {
          tenantId,
          name: 'Old Name',
        },
        userId,
        userId,
      );

      commandTeam.updateName('  New Name  ', userId);
      expect(commandTeam.attributes.name).toBe('New Name');
    });

    it('should throw error when new name is empty', () => {
      const commandTeam = CommandTeam.create(
        {
          tenantId,
          name: 'Old Name',
        },
        userId,
        userId,
      );

      expect(() => commandTeam.updateName('', userId)).toThrow(BadValueError);
      expect(() => commandTeam.updateName('', userId)).toThrow('Command team name cannot be empty');
    });

    it('should throw error when new name is only whitespace', () => {
      const commandTeam = CommandTeam.create(
        {
          tenantId,
          name: 'Old Name',
        },
        userId,
        userId,
      );

      expect(() => commandTeam.updateName('   ', userId)).toThrow(BadValueError);
    });
  });

  describe('updateDescription', () => {
    it('should update command team description', () => {
      const commandTeam = CommandTeam.create(
        {
          tenantId,
          name: 'Incident Command Team Alpha',
          description: 'Old description',
        },
        userId,
        userId,
      );

      commandTeam.updateDescription('New description', userId);
      expect(commandTeam.attributes.description).toBe('New description');
    });

    it('should allow setting description to null', () => {
      const commandTeam = CommandTeam.create(
        {
          tenantId,
          name: 'Incident Command Team Alpha',
          description: 'Old description',
        },
        userId,
        userId,
      );

      commandTeam.updateDescription(null, userId);
      expect(commandTeam.attributes.description).toBeNull();
    });

    it('should update updatedAt timestamp', () => {
      const commandTeam = CommandTeam.create(
        {
          tenantId,
          name: 'Incident Command Team Alpha',
        },
        userId,
        userId,
      );

      const oldUpdatedAt = commandTeam.updatedAt;
      commandTeam.updateDescription('New description', userId);
      expect(commandTeam.updatedAt.getTime()).toBeGreaterThanOrEqual(oldUpdatedAt.getTime());
    });
  });
});
