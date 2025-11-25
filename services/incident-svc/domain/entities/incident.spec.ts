import { describe, it, expect } from 'vitest';
import { Incident } from './incident';
import { UUID } from '@intterra/shared-domain/value-objects';
import { BadValueError } from '@intterra/errors';

describe('Incident Entity', () => {
  const tenantId = new UUID();
  const userId = new UUID();
  const incidentTypeId = new UUID();
  const incidentStatusId = new UUID();

  describe('create', () => {
    it('should create an incident with required fields only', () => {
      const incident = Incident.create(
        {
          tenantId,
          name: 'Wildfire Incident',
          incidentTypeId,
          incidentStatus: incidentStatusId,
          state: 'CA',
          startedAt: new Date('2025-10-13T10:00:00Z'),
          isPublic: false,
          hasAttachments: false,
        },
        userId,
        userId,
      );

      expect(incident).toBeInstanceOf(Incident);
      expect(incident.attributes.tenantId).toBe(tenantId);
      expect(incident.attributes.name).toBe('Wildfire Incident');
      expect(incident.attributes.incidentTypeId).toBe(incidentTypeId);
      expect(incident.attributes.incidentStatus).toBe(incidentStatusId);
      expect(incident.attributes.state).toBe('CA');
      expect(incident.attributes.startedAt).toEqual(new Date('2025-10-13T10:00:00Z'));
      expect(incident.attributes.description).toBeUndefined();
      expect(incident.attributes.incidentSubTypeId).toBeUndefined();
      expect(incident.attributes.counties).toBeUndefined();
      expect(incident.attributes.endedAt).toBeUndefined();
      expect(incident.attributes.workspaceId).toBeUndefined();
      expect(incident.attributes.incidentCommandTeam).toBeUndefined();
      expect(incident.attributes.adminUnits).toBeUndefined();
      expect(incident.attributes.locationDescription).toBeUndefined();
      expect(incident.attributes.geom).toBeUndefined();
      expect(incident.attributes.isPublic).toBe(false);
      expect(incident.attributes.hasAttachments).toBe(false);
      expect(incident.attributes.parentIncidentId).toBeUndefined();
      expect(incident.attributes.hyperlinks).toBeUndefined();
    });

    it('should create an incident with all optional fields', () => {
      const subTypeId = new UUID();
      const workspaceId = new UUID();
      const commandTeamId = new UUID();
      const parentId = new UUID();
      const hyperlinks = [{ url: 'https://example.com' }];

      const incident = Incident.create(
        {
          tenantId,
          name: 'Complex Incident',
          description: 'A complex wildfire incident',
          incidentTypeId,
          incidentSubTypeId: subTypeId,
          incidentStatus: incidentStatusId,
          state: 'CA',
          counties: ['06001', '06013'],
          startedAt: new Date('2025-10-13T10:00:00Z'),
          isPublic: true,
          hasAttachments: true,
          endedAt: new Date('2025-10-13T18:00:00Z'),
          workspaceId,
          incidentCommandTeam: commandTeamId,
          adminUnits: ['Unit-A', 'Unit-B'],
          locationDescription: 'Near Highway 101',
          geom: { type: 'Point', coordinates: [-122.4194, 37.7749] },
          parentIncidentId: parentId,
          hyperlinks,
        },
        userId,
        userId,
      );

      expect(incident.attributes.name).toBe('Complex Incident');
      expect(incident.attributes.description).toBe('A complex wildfire incident');
      expect(incident.attributes.incidentSubTypeId).toBe(subTypeId);
      expect(incident.attributes.counties).toEqual(['06001', '06013']);
      expect(incident.attributes.endedAt).toEqual(new Date('2025-10-13T18:00:00Z'));
      expect(incident.attributes.workspaceId).toBe(workspaceId);
      expect(incident.attributes.incidentCommandTeam).toBe(commandTeamId);
      expect(incident.attributes.adminUnits).toEqual(['Unit-A', 'Unit-B']);
      expect(incident.attributes.locationDescription).toBe('Near Highway 101');
      expect(incident.attributes.geom).toEqual({
        type: 'Point',
        coordinates: [-122.4194, 37.7749],
      });
      expect(incident.attributes.isPublic).toBe(true);
      expect(incident.attributes.hasAttachments).toBe(true);
      expect(incident.attributes.parentIncidentId).toBe(parentId);
      expect(incident.attributes.hyperlinks).toEqual(hyperlinks);
    });

    it('should trim incident name', () => {
      const incident = Incident.create(
        {
          tenantId,
          name: '  Wildfire Incident  ',
          incidentTypeId,
          incidentStatus: incidentStatusId,
          state: 'CA',
          startedAt: new Date('2025-10-13T10:00:00Z'),
          isPublic: false,
          hasAttachments: false,
        },
        userId,
        userId,
      );

      expect(incident.attributes.name).toBe('Wildfire Incident');
    });

    it('should trim state', () => {
      const incident = Incident.create(
        {
          tenantId,
          name: 'Wildfire Incident',
          incidentTypeId,
          incidentStatus: incidentStatusId,
          state: '  CA  ',
          startedAt: new Date('2025-10-13T10:00:00Z'),
          isPublic: false,
          hasAttachments: false,
        },
        userId,
        userId,
      );

      expect(incident.attributes.state).toBe('CA');
    });

    it('should throw error when name is empty', () => {
      expect(() =>
        Incident.create(
          {
            tenantId,
            name: '',
            incidentTypeId,
            incidentStatus: incidentStatusId,
            state: 'CA',
            startedAt: new Date('2025-10-13T10:00:00Z'),
            isPublic: false,
            hasAttachments: false,
          },
          userId,
          userId,
        ),
      ).toThrow('Incident name cannot be empty');
    });

    it('should throw error when name is only whitespace', () => {
      expect(() =>
        Incident.create(
          {
            tenantId,
            name: '   ',
            incidentTypeId,
            incidentStatus: incidentStatusId,
            state: 'CA',
            startedAt: new Date('2025-10-13T10:00:00Z'),
            isPublic: false,
            hasAttachments: false,
          },
          userId,
          userId,
        ),
      ).toThrow(BadValueError);
    });

    it('should throw error when state is empty', () => {
      expect(() =>
        Incident.create(
          {
            tenantId,
            name: 'Wildfire Incident',
            incidentTypeId,
            incidentStatus: incidentStatusId,
            state: '',
            startedAt: new Date('2025-10-13T10:00:00Z'),
            isPublic: false,
            hasAttachments: false,
          },
          userId,
          userId,
        ),
      ).toThrow('State cannot be empty');
    });

    it('should throw error when state is only whitespace', () => {
      expect(() =>
        Incident.create(
          {
            tenantId,
            name: 'Wildfire Incident',
            incidentTypeId,
            incidentStatus: incidentStatusId,
            state: '   ',
            startedAt: new Date('2025-10-13T10:00:00Z'),
            isPublic: false,
            hasAttachments: false,
          },
          userId,
          userId,
        ),
      ).toThrow(BadValueError);
    });

    it('should set createdBy and updatedBy', () => {
      const incident = Incident.create(
        {
          tenantId,
          name: 'Wildfire Incident',
          incidentTypeId,
          incidentStatus: incidentStatusId,
          state: 'CA',
          startedAt: new Date('2025-10-13T10:00:00Z'),
          isPublic: false,
          hasAttachments: false,
        },
        userId,
        userId,
      );

      expect(incident.createdBy).toBe(userId);
      expect(incident.updatedBy).toBe(userId);
    });
  });

  describe('updateName', () => {
    it('should update incident name', () => {
      const incident = Incident.create(
        {
          tenantId,
          name: 'Old Name',
          incidentTypeId,
          incidentStatus: incidentStatusId,
          state: 'CA',
          startedAt: new Date('2025-10-13T10:00:00Z'),
          isPublic: false,
          hasAttachments: false,
        },
        userId,
        userId,
      );

      const oldUpdatedAt = incident.updatedAt;
      incident.updateName('New Name', userId);

      expect(incident.attributes.name).toBe('New Name');
      expect(incident.updatedAt.getTime()).toBeGreaterThanOrEqual(oldUpdatedAt.getTime());
    });

    it('should trim new name', () => {
      const incident = Incident.create(
        {
          tenantId,
          name: 'Old Name',
          incidentTypeId,
          incidentStatus: incidentStatusId,
          state: 'CA',
          startedAt: new Date('2025-10-13T10:00:00Z'),
          isPublic: false,
          hasAttachments: false,
        },
        userId,
        userId,
      );

      incident.updateName('  New Name  ', userId);
      expect(incident.attributes.name).toBe('New Name');
    });

    it('should throw error when new name is empty', () => {
      const incident = Incident.create(
        {
          tenantId,
          name: 'Old Name',
          incidentTypeId,
          incidentStatus: incidentStatusId,
          state: 'CA',
          startedAt: new Date('2025-10-13T10:00:00Z'),
          isPublic: false,
          hasAttachments: false,
        },
        userId,
        userId,
      );

      expect(() => incident.updateName('', userId)).toThrow(BadValueError);
      expect(() => incident.updateName('', userId)).toThrow('Incident name cannot be empty');
    });

    it('should throw error when new name is only whitespace', () => {
      const incident = Incident.create(
        {
          tenantId,
          name: 'Old Name',
          incidentTypeId,
          incidentStatus: incidentStatusId,
          state: 'CA',
          startedAt: new Date('2025-10-13T10:00:00Z'),
          isPublic: false,
          hasAttachments: false,
        },
        userId,
        userId,
      );

      expect(() => incident.updateName('   ', userId)).toThrow(BadValueError);
    });
  });

  describe('updateDescription', () => {
    it('should update incident description', () => {
      const incident = Incident.create(
        {
          tenantId,
          name: 'Incident',
          description: 'Old description',
          incidentTypeId,
          incidentStatus: incidentStatusId,
          state: 'CA',
          startedAt: new Date('2025-10-13T10:00:00Z'),
          isPublic: false,
          hasAttachments: false,
        },
        userId,
        userId,
      );

      incident.updateDescription('New description', userId);
      expect(incident.attributes.description).toBe('New description');
    });

    it('should allow clearing description', () => {
      const incident = Incident.create(
        {
          tenantId,
          name: 'Incident',
          description: 'Old description',
          incidentTypeId,
          incidentStatus: incidentStatusId,
          state: 'CA',
          startedAt: new Date('2025-10-13T10:00:00Z'),
          isPublic: false,
          hasAttachments: false,
        },
        userId,
        userId,
      );

      incident.updateDescription(undefined, userId);
      expect(incident.attributes.description).toBeUndefined();
    });
  });

  describe('updateStatus', () => {
    it('should update incident status', () => {
      const incident = Incident.create(
        {
          tenantId,
          name: 'Incident',
          incidentTypeId,
          incidentStatus: incidentStatusId,
          state: 'CA',
          startedAt: new Date('2025-10-13T10:00:00Z'),
          isPublic: false,
          hasAttachments: false,
        },
        userId,
        userId,
      );

      const newStatusId = new UUID();
      incident.updateStatus(newStatusId, userId);
      expect(incident.attributes.incidentStatus).toBe(newStatusId);
    });
  });

  describe('updateStartedAt', () => {
    it('should update started at date', () => {
      const incident = Incident.create(
        {
          tenantId,
          name: 'Incident',
          incidentTypeId,
          incidentStatus: incidentStatusId,
          state: 'CA',
          startedAt: new Date('2025-10-13T10:00:00Z'),
          isPublic: false,
          hasAttachments: false,
        },
        userId,
        userId,
      );

      const newDate = new Date('2025-10-14T10:00:00Z');
      incident.updateStartedAt(newDate, userId);
      expect(incident.attributes.startedAt).toEqual(newDate);
    });
  });

  describe('updateEndedAt', () => {
    it('should update ended at date', () => {
      const incident = Incident.create(
        {
          tenantId,
          name: 'Incident',
          incidentTypeId,
          incidentStatus: incidentStatusId,
          state: 'CA',
          startedAt: new Date('2025-10-13T10:00:00Z'),
          isPublic: false,
          hasAttachments: false,
        },
        userId,
        userId,
      );

      const endDate = new Date('2025-10-13T18:00:00Z');
      incident.updateEndedAt(endDate, userId);
      expect(incident.attributes.endedAt).toEqual(endDate);
    });

    it('should allow clearing ended at', () => {
      const incident = Incident.create(
        {
          tenantId,
          name: 'Incident',
          incidentTypeId,
          incidentStatus: incidentStatusId,
          state: 'CA',
          startedAt: new Date('2025-10-13T10:00:00Z'),
          isPublic: false,
          hasAttachments: false,
          endedAt: new Date('2025-10-13T18:00:00Z'),
        },
        userId,
        userId,
      );

      incident.updateEndedAt(undefined, userId);
      expect(incident.attributes.endedAt).toBeUndefined();
    });
  });

  describe('markAsPublic', () => {
    it('should mark incident as public', () => {
      const incident = Incident.create(
        {
          tenantId,
          name: 'Incident',
          incidentTypeId,
          incidentStatus: incidentStatusId,
          state: 'CA',
          startedAt: new Date('2025-10-13T10:00:00Z'),
          hasAttachments: false,
          isPublic: false,
        },
        userId,
        userId,
      );

      incident.markAsPublic(userId);
      expect(incident.attributes.isPublic).toBe(true);
    });
  });

  describe('markAsPrivate', () => {
    it('should mark incident as private', () => {
      const incident = Incident.create(
        {
          tenantId,
          name: 'Incident',
          incidentTypeId,
          incidentStatus: incidentStatusId,
          state: 'CA',
          startedAt: new Date('2025-10-13T10:00:00Z'),
          hasAttachments: false,
          isPublic: true,
        },
        userId,
        userId,
      );

      incident.markAsPrivate(userId);
      expect(incident.attributes.isPublic).toBe(false);
    });
  });

  describe('updateIncidentType', () => {
    it('should update incident type', () => {
      const incident = Incident.create(
        {
          tenantId,
          name: 'Incident',
          incidentTypeId,
          incidentStatus: incidentStatusId,
          state: 'CA',
          startedAt: new Date('2025-10-13T10:00:00Z'),
          hasAttachments: false,
          isPublic: false,
        },
        userId,
        userId,
      );

      const newTypeId = new UUID();
      incident.updateIncidentType(newTypeId, userId);
      expect(incident.attributes.incidentTypeId).toBe(newTypeId);
    });
  });

  describe('updateIncidentSubType', () => {
    it('should update incident sub type', () => {
      const incident = Incident.create(
        {
          tenantId,
          name: 'Incident',
          incidentTypeId,
          incidentStatus: incidentStatusId,
          state: 'CA',
          startedAt: new Date('2025-10-13T10:00:00Z'),
          hasAttachments: false,
          isPublic: false,
        },
        userId,
        userId,
      );

      const subTypeId = new UUID();
      incident.updateIncidentSubType(subTypeId, userId);
      expect(incident.attributes.incidentSubTypeId).toBe(subTypeId);
    });

    it('should allow clearing incident sub type', () => {
      const subTypeId = new UUID();
      const incident = Incident.create(
        {
          tenantId,
          name: 'Incident',
          incidentTypeId,
          incidentSubTypeId: subTypeId,
          incidentStatus: incidentStatusId,
          state: 'CA',
          startedAt: new Date('2025-10-13T10:00:00Z'),
          hasAttachments: false,
          isPublic: false,
        },
        userId,
        userId,
      );

      incident.updateIncidentSubType(undefined, userId);
      expect(incident.attributes.incidentSubTypeId).toBeUndefined();
    });
  });

  describe('updateState', () => {
    it('should update state', () => {
      const incident = Incident.create(
        {
          tenantId,
          name: 'Incident',
          incidentTypeId,
          incidentStatus: incidentStatusId,
          state: 'CA',
          startedAt: new Date('2025-10-13T10:00:00Z'),
          hasAttachments: false,
          isPublic: false,
        },
        userId,
        userId,
      );

      incident.updateState('NY', userId);
      expect(incident.attributes.state).toBe('NY');
    });

    it('should trim state', () => {
      const incident = Incident.create(
        {
          tenantId,
          name: 'Incident',
          incidentTypeId,
          incidentStatus: incidentStatusId,
          state: 'CA',
          startedAt: new Date('2025-10-13T10:00:00Z'),
          hasAttachments: false,
          isPublic: false,
        },
        userId,
        userId,
      );

      incident.updateState('  NY  ', userId);
      expect(incident.attributes.state).toBe('NY');
    });

    it('should throw error when state is empty', () => {
      const incident = Incident.create(
        {
          tenantId,
          name: 'Incident',
          incidentTypeId,
          incidentStatus: incidentStatusId,
          state: 'CA',
          startedAt: new Date('2025-10-13T10:00:00Z'),
          hasAttachments: false,
          isPublic: false,
        },
        userId,
        userId,
      );

      expect(() => incident.updateState('', userId)).toThrow('State cannot be empty');
    });
  });

  describe('updateWorkspace', () => {
    it('should update workspace', () => {
      const incident = Incident.create(
        {
          tenantId,
          name: 'Incident',
          incidentTypeId,
          incidentStatus: incidentStatusId,
          state: 'CA',
          startedAt: new Date('2025-10-13T10:00:00Z'),
          hasAttachments: false,
          isPublic: false,
        },
        userId,
        userId,
      );

      const workspaceId = new UUID();
      incident.updateWorkspace(workspaceId, userId);
      expect(incident.attributes.workspaceId).toBe(workspaceId);
    });

    it('should allow clearing workspace', () => {
      const workspaceId = new UUID();
      const incident = Incident.create(
        {
          tenantId,
          name: 'Incident',
          incidentTypeId,
          incidentStatus: incidentStatusId,
          state: 'CA',
          startedAt: new Date('2025-10-13T10:00:00Z'),
          hasAttachments: false,
          isPublic: false,
          workspaceId,
        },
        userId,
        userId,
      );

      incident.updateWorkspace(undefined, userId);
      expect(incident.attributes.workspaceId).toBeUndefined();
    });
  });

  describe('updateIncidentCommandTeam', () => {
    it('should update command team', () => {
      const incident = Incident.create(
        {
          tenantId,
          name: 'Incident',
          incidentTypeId,
          incidentStatus: incidentStatusId,
          state: 'CA',
          startedAt: new Date('2025-10-13T10:00:00Z'),
          hasAttachments: false,
          isPublic: false,
        },
        userId,
        userId,
      );

      const commandTeamId = new UUID();
      incident.updateIncidentCommandTeam(commandTeamId, userId);
      expect(incident.attributes.incidentCommandTeam).toBe(commandTeamId);
    });

    it('should allow clearing command team', () => {
      const commandTeamId = new UUID();
      const incident = Incident.create(
        {
          tenantId,
          name: 'Incident',
          incidentTypeId,
          incidentStatus: incidentStatusId,
          state: 'CA',
          startedAt: new Date('2025-10-13T10:00:00Z'),
          hasAttachments: false,
          isPublic: false,
          incidentCommandTeam: commandTeamId,
        },
        userId,
        userId,
      );

      incident.updateIncidentCommandTeam(undefined, userId);
      expect(incident.attributes.incidentCommandTeam).toBeUndefined();
    });
  });

  describe('updateLocationDescription', () => {
    it('should update location description', () => {
      const incident = Incident.create(
        {
          tenantId,
          name: 'Incident',
          incidentTypeId,
          incidentStatus: incidentStatusId,
          state: 'CA',
          startedAt: new Date('2025-10-13T10:00:00Z'),
          hasAttachments: false,
          isPublic: false,
        },
        userId,
        userId,
      );

      incident.updateLocationDescription('Near the river', userId);
      expect(incident.attributes.locationDescription).toBe('Near the river');
    });

    it('should allow clearing location description', () => {
      const incident = Incident.create(
        {
          tenantId,
          name: 'Incident',
          incidentTypeId,
          incidentStatus: incidentStatusId,
          state: 'CA',
          startedAt: new Date('2025-10-13T10:00:00Z'),
          hasAttachments: false,
          isPublic: false,
          locationDescription: 'Old location',
        },
        userId,
        userId,
      );

      incident.updateLocationDescription(undefined, userId);
      expect(incident.attributes.locationDescription).toBeUndefined();
    });
  });

  describe('updateGeometry', () => {
    it('should update geometry', () => {
      const incident = Incident.create(
        {
          tenantId,
          name: 'Incident',
          incidentTypeId,
          incidentStatus: incidentStatusId,
          state: 'CA',
          startedAt: new Date('2025-10-13T10:00:00Z'),
          hasAttachments: false,
          isPublic: false,
        },
        userId,
        userId,
      );

      const geom = { type: 'Point' as const, coordinates: [-122.4194, 37.7749] };
      incident.updateGeometry(geom, userId);
      expect(incident.attributes.geom).toEqual(geom);
    });

    it('should allow clearing geometry', () => {
      const incident = Incident.create(
        {
          tenantId,
          name: 'Incident',
          incidentTypeId,
          incidentStatus: incidentStatusId,
          state: 'CA',
          startedAt: new Date('2025-10-13T10:00:00Z'),
          hasAttachments: false,
          isPublic: false,
          geom: { type: 'Point' as const, coordinates: [-122.4194, 37.7749] },
        },
        userId,
        userId,
      );

      incident.updateGeometry(undefined, userId);
      expect(incident.attributes.geom).toBeUndefined();
    });
  });

  describe('updateHasAttachments', () => {
    it('should update has attachments', () => {
      const incident = Incident.create(
        {
          tenantId,
          name: 'Incident',
          incidentTypeId,
          incidentStatus: incidentStatusId,
          state: 'CA',
          startedAt: new Date('2025-10-13T10:00:00Z'),
          hasAttachments: false,
          isPublic: false,
        },
        userId,
        userId,
      );

      incident.updateHasAttachments(true, userId);
      expect(incident.attributes.hasAttachments).toBe(true);
    });
  });

  describe('updateParentIncident', () => {
    it('should update parent incident', () => {
      const incident = Incident.create(
        {
          tenantId,
          name: 'Incident',
          incidentTypeId,
          incidentStatus: incidentStatusId,
          state: 'CA',
          startedAt: new Date('2025-10-13T10:00:00Z'),
          hasAttachments: false,
          isPublic: false,
        },
        userId,
        userId,
      );

      const parentId = new UUID();
      incident.updateParentIncident(parentId, userId);
      expect(incident.attributes.parentIncidentId).toBe(parentId);
    });

    it('should allow clearing parent incident', () => {
      const parentId = new UUID();
      const incident = Incident.create(
        {
          tenantId,
          name: 'Incident',
          incidentTypeId,
          incidentStatus: incidentStatusId,
          state: 'CA',
          startedAt: new Date('2025-10-13T10:00:00Z'),
          hasAttachments: false,
          isPublic: false,
          parentIncidentId: parentId,
        },
        userId,
        userId,
      );

      incident.updateParentIncident(undefined, userId);
      expect(incident.attributes.parentIncidentId).toBeUndefined();
    });
  });

  describe('updateHyperlinks', () => {
    it('should update hyperlinks', () => {
      const incident = Incident.create(
        {
          tenantId,
          name: 'Incident',
          incidentTypeId,
          incidentStatus: incidentStatusId,
          state: 'CA',
          startedAt: new Date('2025-10-13T10:00:00Z'),
          hasAttachments: false,
          isPublic: false,
        },
        userId,
        userId,
      );

      const hyperlinks = [{ url: 'https://example.com' }];
      incident.updateHyperlinks(hyperlinks, userId);
      expect(incident.attributes.hyperlinks).toEqual(hyperlinks);
    });

    it('should allow clearing hyperlinks', () => {
      const incident = Incident.create(
        {
          tenantId,
          name: 'Incident',
          incidentTypeId,
          incidentStatus: incidentStatusId,
          state: 'CA',
          startedAt: new Date('2025-10-13T10:00:00Z'),
          hasAttachments: false,
          isPublic: false,
          hyperlinks: [{ url: 'https://example.com' }],
        },
        userId,
        userId,
      );

      incident.updateHyperlinks(undefined, userId);
      expect(incident.attributes.hyperlinks).toBeUndefined();
    });
  });
});
