import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { 
  IncidentPerimeterService, 
  ReverseGeofenceService, 
  RGIIndexService, 
  IncidentRGIReindexService 
} from '../../src/services/proximity.service.js';
import { DatabaseService } from '../../src/services/database.service.js';

// Mock the DatabaseService
vi.mock('../../src/services/database.service.js', () => ({
  DatabaseService: vi.fn().mockImplementation(() => ({
    readDb: {
      selectFrom: vi.fn().mockReturnValue({
        select: vi.fn().mockReturnValue({
          where: vi.fn().mockReturnValue({
            where: vi.fn().mockReturnValue({
              execute: vi.fn().mockResolvedValue([])
            })
          })
        })
      })
    },
    db: {
      transaction: vi.fn().mockReturnValue({
        execute: vi.fn().mockImplementation(async (callback) => {
          return await callback({
            deleteFrom: vi.fn().mockReturnValue({
              where: vi.fn().mockReturnValue({
                where: vi.fn().mockReturnValue({
                  execute: vi.fn().mockResolvedValue(undefined)
                })
              })
            }),
            insertInto: vi.fn().mockReturnValue({
              values: vi.fn().mockReturnValue({
                execute: vi.fn().mockResolvedValue(undefined)
              })
            })
          });
        })
      }),
      deleteFrom: vi.fn().mockReturnValue({
        where: vi.fn().mockReturnValue({
          execute: vi.fn().mockResolvedValue(undefined)
        })
      }),
      insertInto: vi.fn().mockReturnValue({
        values: vi.fn().mockReturnValue({
          execute: vi.fn().mockResolvedValue(undefined)
        })
      })
    }
  }))
}));

describe('IncidentPerimeterService', () => {
  let service: IncidentPerimeterService;
  let mockDatabaseService: any;

  beforeEach(() => {
    mockDatabaseService = new DatabaseService();
    service = new IncidentPerimeterService(mockDatabaseService);
  });

  afterEach(() => {
    vi.clearAllMocks();
  });

  describe('findIncidentsWithinPerimeter', () => {
    it('should find incidents within perimeter', async () => {
      const mockIncidents = [
        { incidentId: 'incident-1', distance: 500.5 },
        { incidentId: 'incident-2', distance: 750.2 }
      ];

      const mockExecute = vi.fn().mockResolvedValue(mockIncidents);
      const mockWhere = vi.fn().mockReturnValue({
        where: vi.fn().mockReturnValue({
          execute: mockExecute
        })
      });
      const mockSelect = vi.fn().mockReturnValue({
        where: mockWhere
      });
      const mockSelectFrom = vi.fn().mockReturnValue({
        select: mockSelect
      });

      mockDatabaseService.readDb.selectFrom = mockSelectFrom;

      const result = await service.findIncidentsWithinPerimeter(40.7128, -74.0060, 1000);

      expect(result).toEqual([
        { incidentId: 'incident-1', distanceMeters: 501 },
        { incidentId: 'incident-2', distanceMeters: 750 }
      ]);
      expect(mockSelectFrom).toHaveBeenCalledWith('proximity.incidents as i');
    });

    it('should return empty array when no incidents found', async () => {
      const mockExecute = vi.fn().mockResolvedValue([]);
      const mockWhere = vi.fn().mockReturnValue({
        where: vi.fn().mockReturnValue({
          execute: mockExecute
        })
      });
      const mockSelect = vi.fn().mockReturnValue({
        where: mockWhere
      });
      const mockSelectFrom = vi.fn().mockReturnValue({
        select: mockSelect
      });

      mockDatabaseService.readDb.selectFrom = mockSelectFrom;

      const result = await service.findIncidentsWithinPerimeter(40.7128, -74.0060, 1000);

      expect(result).toEqual([]);
    });

    it('should handle different coordinate values', async () => {
      const mockExecute = vi.fn().mockResolvedValue([]);
      const mockWhere = vi.fn().mockReturnValue({
        where: vi.fn().mockReturnValue({
          execute: mockExecute
        })
      });
      const mockSelect = vi.fn().mockReturnValue({
        where: mockWhere
      });
      const mockSelectFrom = vi.fn().mockReturnValue({
        select: mockSelect
      });

      mockDatabaseService.readDb.selectFrom = mockSelectFrom;

      await service.findIncidentsWithinPerimeter(-33.9249, 18.4241, 500);

      expect(mockSelectFrom).toHaveBeenCalledWith('proximity.incidents as i');
    });
  });
});

describe('ReverseGeofenceService', () => {
  let service: ReverseGeofenceService;
  let mockDatabaseService: any;

  beforeEach(() => {
    mockDatabaseService = new DatabaseService();
    service = new ReverseGeofenceService(mockDatabaseService);
  });

  afterEach(() => {
    vi.clearAllMocks();
  });

  describe('findActiveIncidentsForUser', () => {
    it('should find active incidents for user', async () => {
      const mockIncidents = [
        { incidentId: 'incident-1', distanceMeters: 500, loiId: 'loi-1' },
        { incidentId: 'incident-2', distanceMeters: 750, loiId: 'loi-2' }
      ];

      const mockExecute = vi.fn().mockResolvedValue(mockIncidents);
      const mockWhere = vi.fn().mockReturnValue({
        where: vi.fn().mockReturnValue({
          execute: mockExecute
        })
      });
      const mockInnerJoin = vi.fn().mockReturnValue({
        select: vi.fn().mockReturnValue({
          where: mockWhere
        })
      });
      const mockSelectFrom = vi.fn().mockReturnValue({
        innerJoin: mockInnerJoin
      });

      mockDatabaseService.readDb.selectFrom = mockSelectFrom;

      const result = await service.findActiveIncidentsForUser('user-123');

      expect(result).toEqual(mockIncidents);
      expect(mockSelectFrom).toHaveBeenCalledWith('proximity.reverse_geofence_index as rgi');
    });

    it('should return empty array when no incidents found', async () => {
      const mockExecute = vi.fn().mockResolvedValue([]);
      const mockWhere = vi.fn().mockReturnValue({
        where: vi.fn().mockReturnValue({
          execute: mockExecute
        })
      });
      const mockInnerJoin = vi.fn().mockReturnValue({
        select: vi.fn().mockReturnValue({
          where: mockWhere
        })
      });
      const mockSelectFrom = vi.fn().mockReturnValue({
        innerJoin: mockInnerJoin
      });

      mockDatabaseService.readDb.selectFrom = mockSelectFrom;

      const result = await service.findActiveIncidentsForUser('user-123');

      expect(result).toEqual([]);
    });
  });

  describe('findIncidentsForLoi', () => {
    it('should find incidents for specific LOI', async () => {
      const mockIncidents = [
        { incidentId: 'incident-1', distanceMeters: 500 },
        { incidentId: 'incident-2', distanceMeters: 750 }
      ];

      const mockExecute = vi.fn().mockResolvedValue(mockIncidents);
      const mockWhere = vi.fn().mockReturnValue({
        where: vi.fn().mockReturnValue({
          where: vi.fn().mockReturnValue({
            execute: mockExecute
          })
        })
      });
      const mockInnerJoin = vi.fn().mockReturnValue({
        select: vi.fn().mockReturnValue({
          where: mockWhere
        })
      });
      const mockSelectFrom = vi.fn().mockReturnValue({
        innerJoin: mockInnerJoin
      });

      mockDatabaseService.readDb.selectFrom = mockSelectFrom;

      const result = await service.findIncidentsForLoi('loi-123', 'user-123');

      expect(result).toEqual(mockIncidents);
      expect(mockSelectFrom).toHaveBeenCalledWith('proximity.reverse_geofence_index as rgi');
    });

    it('should return empty array when no incidents found for LOI', async () => {
      const mockExecute = vi.fn().mockResolvedValue([]);
      const mockWhere = vi.fn().mockReturnValue({
        where: vi.fn().mockReturnValue({
          where: vi.fn().mockReturnValue({
            execute: mockExecute
          })
        })
      });
      const mockInnerJoin = vi.fn().mockReturnValue({
        select: vi.fn().mockReturnValue({
          where: mockWhere
        })
      });
      const mockSelectFrom = vi.fn().mockReturnValue({
        innerJoin: mockInnerJoin
      });

      mockDatabaseService.readDb.selectFrom = mockSelectFrom;

      const result = await service.findIncidentsForLoi('loi-123', 'user-123');

      expect(result).toEqual([]);
    });
  });
});

describe('RGIIndexService', () => {
  let service: RGIIndexService;
  let mockDatabaseService: any;

  beforeEach(() => {
    mockDatabaseService = new DatabaseService();
    service = new RGIIndexService(mockDatabaseService);
  });

  afterEach(() => {
    vi.clearAllMocks();
  });

  describe('computeIncidentsForLoi', () => {
    it('should compute incidents for LOI successfully', async () => {
      const mockIncidents = [
        { incidentId: 'incident-1', incidentCreationTimestamp: '2023-01-01T00:00:00Z', distance: 500 },
        { incidentId: 'incident-2', incidentCreationTimestamp: '2023-01-01T01:00:00Z', distance: 750 }
      ];

      const mockExecute = vi.fn().mockResolvedValue(mockIncidents);
      const mockWhere = vi.fn().mockReturnValue({
        where: vi.fn().mockReturnValue({
          execute: mockExecute
        })
      });
      const mockSelect = vi.fn().mockReturnValue({
        where: mockWhere
      });
      const mockSelectFrom = vi.fn().mockReturnValue({
        select: mockSelect
      });

      mockDatabaseService.readDb.selectFrom = mockSelectFrom;

      await service.computeIncidentsForLoi('loi-123', 'user-123', 40.7128, -74.0060, 1000);

      expect(mockSelectFrom).toHaveBeenCalledWith('proximity.incidents as i');
    });

    it('should handle incidents within radius only', async () => {
      const mockIncidents = [
        { incidentId: 'incident-1', incidentCreationTimestamp: '2023-01-01T00:00:00Z', distance: 500 },
        { incidentId: 'incident-2', incidentCreationTimestamp: '2023-01-01T01:00:00Z', distance: 1500 } // Outside radius
      ];

      const mockExecute = vi.fn().mockResolvedValue(mockIncidents);
      const mockWhere = vi.fn().mockReturnValue({
        where: vi.fn().mockReturnValue({
          execute: mockExecute
        })
      });
      const mockSelect = vi.fn().mockReturnValue({
        where: mockWhere
      });
      const mockSelectFrom = vi.fn().mockReturnValue({
        select: mockSelect
      });

      mockDatabaseService.readDb.selectFrom = mockSelectFrom;

      await service.computeIncidentsForLoi('loi-123', 'user-123', 40.7128, -74.0060, 1000);

      expect(mockSelectFrom).toHaveBeenCalledWith('proximity.incidents as i');
    });

    it('should handle empty incidents list', async () => {
      const mockExecute = vi.fn().mockResolvedValue([]);
      const mockWhere = vi.fn().mockReturnValue({
        where: vi.fn().mockReturnValue({
          execute: mockExecute
        })
      });
      const mockSelect = vi.fn().mockReturnValue({
        where: mockWhere
      });
      const mockSelectFrom = vi.fn().mockReturnValue({
        select: mockSelect
      });

      mockDatabaseService.readDb.selectFrom = mockSelectFrom;

      await service.computeIncidentsForLoi('loi-123', 'user-123', 40.7128, -74.0060, 1000);

      expect(mockSelectFrom).toHaveBeenCalledWith('proximity.incidents as i');
    });
  });
});

describe('IncidentRGIReindexService', () => {
  let service: IncidentRGIReindexService;
  let mockDatabaseService: any;

  beforeEach(() => {
    mockDatabaseService = new DatabaseService();
    service = new IncidentRGIReindexService(mockDatabaseService);
  });

  afterEach(() => {
    vi.clearAllMocks();
  });

  describe('rebuildRGIForIncident', () => {
    it('should rebuild RGI for incident successfully', async () => {
      const mockIncident = {
        incidentId: 'incident-123',
        location: { coordinates: [-74.0060, 40.7128] },
        radiusMeters: 1000,
        incidentCreationTimestamp: '2023-01-01T00:00:00Z'
      };

      const mockLois = [
        { loiId: 'loi-1', userId: 'user-1', radiusMeters: 500, distance: 300 },
        { loiId: 'loi-2', userId: 'user-2', radiusMeters: 800, distance: 900 } // Outside LOI radius
      ];

      // Mock incident query
      const mockIncidentExecute = vi.fn().mockResolvedValue(mockIncident);
      const mockIncidentSelectFrom = vi.fn().mockReturnValue({
        selectAll: vi.fn().mockReturnValue({
          where: vi.fn().mockReturnValue({
            executeTakeFirst: mockIncidentExecute
          })
        })
      });

      // Mock LOIs query
      const mockLoisExecute = vi.fn().mockResolvedValue(mockLois);
      const mockLoisWhere = vi.fn().mockReturnValue({
        where: vi.fn().mockReturnValue({
          execute: mockLoisExecute
        })
      });
      const mockLoisSelect = vi.fn().mockReturnValue({
        where: mockLoisWhere
      });
      const mockLoisSelectFrom = vi.fn().mockReturnValue({
        select: mockLoisSelect
      });

      mockDatabaseService.readDb.selectFrom = vi.fn()
        .mockReturnValueOnce(mockIncidentSelectFrom()) // First call for incident
        .mockReturnValueOnce(mockLoisSelectFrom()); // Second call for LOIs

      await service.rebuildRGIForIncident('incident-123');

      expect(mockIncidentExecute).toHaveBeenCalled();
      expect(mockLoisExecute).toHaveBeenCalled();
    });

    it('should throw error when incident not found', async () => {
      const mockIncidentExecute = vi.fn().mockResolvedValue(undefined);
      const mockIncidentSelectFrom = vi.fn().mockReturnValue({
        selectAll: vi.fn().mockReturnValue({
          where: vi.fn().mockReturnValue({
            executeTakeFirst: mockIncidentExecute
          })
        })
      });

      mockDatabaseService.readDb.selectFrom = mockIncidentSelectFrom;

      await expect(service.rebuildRGIForIncident('incident-123')).rejects.toThrow(
        'Incident not found: incident-123'
      );
    });

    it('should handle LOIs within incident radius only', async () => {
      const mockIncident = {
        incidentId: 'incident-123',
        location: { coordinates: [-74.0060, 40.7128] },
        radiusMeters: 1000,
        incidentCreationTimestamp: '2023-01-01T00:00:00Z'
      };

      const mockLois = [
        { loiId: 'loi-1', userId: 'user-1', radiusMeters: 500, distance: 300 },
        { loiId: 'loi-2', userId: 'user-2', radiusMeters: 800, distance: 1200 } // Outside incident radius
      ];

      // Mock incident query
      const mockIncidentExecute = vi.fn().mockResolvedValue(mockIncident);
      const mockIncidentSelectFrom = vi.fn().mockReturnValue({
        selectAll: vi.fn().mockReturnValue({
          where: vi.fn().mockReturnValue({
            executeTakeFirst: mockIncidentExecute
          })
        })
      });

      // Mock LOIs query
      const mockLoisExecute = vi.fn().mockResolvedValue(mockLois);
      const mockLoisWhere = vi.fn().mockReturnValue({
        where: vi.fn().mockReturnValue({
          execute: mockLoisExecute
        })
      });
      const mockLoisSelect = vi.fn().mockReturnValue({
        where: mockLoisWhere
      });
      const mockLoisSelectFrom = vi.fn().mockReturnValue({
        select: mockLoisSelect
      });

      mockDatabaseService.readDb.selectFrom = vi.fn()
        .mockReturnValueOnce(mockIncidentSelectFrom()) // First call for incident
        .mockReturnValueOnce(mockLoisSelectFrom()); // Second call for LOIs

      await service.rebuildRGIForIncident('incident-123');

      expect(mockIncidentExecute).toHaveBeenCalled();
      expect(mockLoisExecute).toHaveBeenCalled();
    });

    it('should handle empty LOIs list', async () => {
      const mockIncident = {
        incidentId: 'incident-123',
        location: { coordinates: [-74.0060, 40.7128] },
        radiusMeters: 1000,
        incidentCreationTimestamp: '2023-01-01T00:00:00Z'
      };

      // Mock incident query
      const mockIncidentExecute = vi.fn().mockResolvedValue(mockIncident);
      const mockIncidentSelectFrom = vi.fn().mockReturnValue({
        selectAll: vi.fn().mockReturnValue({
          where: vi.fn().mockReturnValue({
            executeTakeFirst: mockIncidentExecute
          })
        })
      });

      // Mock LOIs query
      const mockLoisExecute = vi.fn().mockResolvedValue([]);
      const mockLoisWhere = vi.fn().mockReturnValue({
        where: vi.fn().mockReturnValue({
          execute: mockLoisExecute
        })
      });
      const mockLoisSelect = vi.fn().mockReturnValue({
        where: mockLoisWhere
      });
      const mockLoisSelectFrom = vi.fn().mockReturnValue({
        select: mockLoisSelect
      });

      mockDatabaseService.readDb.selectFrom = vi.fn()
        .mockReturnValueOnce(mockIncidentSelectFrom()) // First call for incident
        .mockReturnValueOnce(mockLoisSelectFrom()); // Second call for LOIs

      await service.rebuildRGIForIncident('incident-123');

      expect(mockIncidentExecute).toHaveBeenCalled();
      expect(mockLoisExecute).toHaveBeenCalled();
    });
  });
});
