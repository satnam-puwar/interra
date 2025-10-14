import { describe, it, expect, vi, beforeEach } from 'vitest';
import { PerimeterStateService } from '../app/services/perimeter-state.service.js';
import type {
  IUserPerimeterStateRepository,
  Incident,
  UserPerimeterState,
} from '../domain/interfaces/index.js';
import type { RedisService } from '../app/services/redis.service.js';

const mockRedisService = {
  hGetAll: vi.fn(),
  hSet: vi.fn(),
  client: { expire: vi.fn() },
} as unknown as RedisService;

const mockUserPerimeterStateRepository = {
  getState: vi.fn(),
  upsertState: vi.fn(),
} as unknown as IUserPerimeterStateRepository;

describe('PerimeterStateService', () => {
  let service: PerimeterStateService;

  beforeEach(() => {
    vi.clearAllMocks();
    service = new PerimeterStateService(mockRedisService, mockUserPerimeterStateRepository);
  });

  describe('checkPerimeterTransition', () => {
    it('should detect entry transition (outside -> inside)', async () => {
      const userId = 'user-123';
      const incidentId = 'incident-456';
      const distanceMeters = 500;
      const incident: Incident = {
        incidentId,
        tenantId: 'tenant-123',
        name: 'Test Incident',
        location: 'POINT(-74.0060 40.7128)',
        radiusMeters: 1000,
        status: 'active',
        incidentCreationTimestamp: new Date(),
        createdAt: new Date(),
        updatedAt: new Date(),
      };
      const incidentsWithRadius = [{ incident, distanceMeters }];
      const previousState: UserPerimeterState = {
        userId,
        incidentId,
        isInside: false,
        distanceMeters: 1500,
        enteredAt: null,
        lastNotifiedAt: null,
        notificationCount: 0,
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      vi.mocked(mockRedisService.hGetAll).mockResolvedValue({});
      vi.mocked(mockUserPerimeterStateRepository.getState).mockResolvedValue(previousState);
      vi.mocked(mockUserPerimeterStateRepository.upsertState).mockResolvedValue(previousState);

      const transitions = await service.checkPerimeterTransition(userId, incidentsWithRadius);
      expect(transitions).toHaveLength(1);
      expect(transitions[0]).toMatchObject({
        userId,
        incidentId,
        transitionType: 'entry',
        shouldNotify: true,
        notificationType: 'entry',
        distanceMeters,
      });
    });

    it('should detect exit transition (inside -> outside)', async () => {
      const userId = 'user-123';
      const incidentId = 'incident-456';
      const distanceMeters = 1500;
      const incident: Incident = {
        incidentId,
        tenantId: 'tenant-123',
        name: 'Test Incident',
        location: 'POINT(-74.0060 40.7128)',
        radiusMeters: 1000,
        status: 'active',
        incidentCreationTimestamp: new Date(),
        createdAt: new Date(),
        updatedAt: new Date(),
      };
      const incidentsWithRadius = [{ incident, distanceMeters }];
      const previousState: UserPerimeterState = {
        userId,
        incidentId,
        isInside: true,
        distanceMeters: 500,
        enteredAt: new Date(),
        lastNotifiedAt: new Date(),
        notificationCount: 1,
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      vi.mocked(mockRedisService.hGetAll).mockResolvedValue({});
      vi.mocked(mockUserPerimeterStateRepository.getState).mockResolvedValue(previousState);
      vi.mocked(mockUserPerimeterStateRepository.upsertState).mockResolvedValue(previousState);

      const transitions = await service.checkPerimeterTransition(userId, incidentsWithRadius);
      expect(transitions).toHaveLength(1);
      expect(transitions[0]).toMatchObject({
        userId,
        incidentId,
        transitionType: 'exit',
        shouldNotify: false,
        notificationType: undefined,
        distanceMeters,
      });
    });

    it('should detect stay_inside transition and send reminder if interval elapsed', async () => {
      const userId = 'user-123';
      const incidentId = 'incident-456';
      const distanceMeters = 500;
      const incident: Incident = {
        incidentId,
        tenantId: 'tenant-123',
        name: 'Test Incident',
        location: 'POINT(-74.0060 40.7128)',
        radiusMeters: 1000,
        status: 'active',
        incidentCreationTimestamp: new Date(),
        createdAt: new Date(),
        updatedAt: new Date(),
      };
      const incidentsWithRadius = [{ incident, distanceMeters }];
      const lastNotifiedAt = new Date(Date.now() - 35 * 60 * 1000);
      const previousState: UserPerimeterState = {
        userId,
        incidentId,
        isInside: true,
        distanceMeters: 600,
        enteredAt: new Date(Date.now() - 60 * 60 * 1000),
        lastNotifiedAt,
        notificationCount: 1,
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      vi.mocked(mockRedisService.hGetAll).mockResolvedValue({});
      vi.mocked(mockUserPerimeterStateRepository.getState).mockResolvedValue(previousState);
      vi.mocked(mockUserPerimeterStateRepository.upsertState).mockResolvedValue(previousState);

      const transitions = await service.checkPerimeterTransition(userId, incidentsWithRadius);
      expect(transitions).toHaveLength(1);
      expect(transitions[0]).toMatchObject({
        userId,
        incidentId,
        transitionType: 'stay_inside',
        shouldNotify: true,
        notificationType: 'reminder_inside',
        distanceMeters,
      });
    });

    it('should not send reminder if interval has not elapsed', async () => {
      const userId = 'user-123';
      const incidentId = 'incident-456';
      const distanceMeters = 500;
      const incident: Incident = {
        incidentId,
        tenantId: 'tenant-123',
        name: 'Test Incident',
        location: 'POINT(-74.0060 40.7128)',
        radiusMeters: 1000,
        status: 'active',
        incidentCreationTimestamp: new Date(),
        createdAt: new Date(),
        updatedAt: new Date(),
      };
      const incidentsWithRadius = [{ incident, distanceMeters }];
      const lastNotifiedAt = new Date(Date.now() - 10 * 60 * 1000);
      const previousState: UserPerimeterState = {
        userId,
        incidentId,
        isInside: true,
        distanceMeters: 600,
        enteredAt: new Date(Date.now() - 60 * 60 * 1000),
        lastNotifiedAt,
        notificationCount: 1,
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      vi.mocked(mockRedisService.hGetAll).mockResolvedValue({});
      vi.mocked(mockUserPerimeterStateRepository.getState).mockResolvedValue(previousState);
      vi.mocked(mockUserPerimeterStateRepository.upsertState).mockResolvedValue(previousState);

      const transitions = await service.checkPerimeterTransition(userId, incidentsWithRadius);
      expect(transitions).toHaveLength(1);
      expect(transitions[0]).toMatchObject({
        userId,
        incidentId,
        transitionType: 'stay_inside',
        shouldNotify: false,
        notificationType: undefined,
        distanceMeters,
      });
    });

    it('should handle multiple incidents independently', async () => {
      const userId = 'user-123';
      const incident1: Incident = {
        incidentId: 'incident-1',
        tenantId: 'tenant-123',
        name: 'Test Incident 1',
        location: 'POINT(-74.0060 40.7128)',
        radiusMeters: 1000,
        status: 'active',
        incidentCreationTimestamp: new Date(),
        createdAt: new Date(),
        updatedAt: new Date(),
      };
      const incident2: Incident = {
        incidentId: 'incident-2',
        tenantId: 'tenant-123',
        name: 'Test Incident 2',
        location: 'POINT(-74.0060 40.7128)',
        radiusMeters: 2000,
        status: 'active',
        incidentCreationTimestamp: new Date(),
        createdAt: new Date(),
        updatedAt: new Date(),
      };
      const incidentsWithRadius = [
        { incident: incident1, distanceMeters: 500 },
        { incident: incident2, distanceMeters: 1500 },
      ];

      vi.mocked(mockRedisService.hGetAll).mockResolvedValue({});
      vi.mocked(mockUserPerimeterStateRepository.getState).mockResolvedValue(null);
      vi.mocked(mockUserPerimeterStateRepository.upsertState).mockImplementation(
        async state =>
          ({
            ...state,
            createdAt: new Date(),
            updatedAt: new Date(),
          }) as UserPerimeterState,
      );

      const transitions = await service.checkPerimeterTransition(userId, incidentsWithRadius);
      expect(transitions).toHaveLength(2);
      expect(transitions[0]).toMatchObject({
        userId,
        incidentId: 'incident-1',
        transitionType: 'entry',
        shouldNotify: true,
        notificationType: 'entry',
        distanceMeters: 500,
      });
      expect(transitions[1]).toMatchObject({
        userId,
        incidentId: 'incident-2',
        transitionType: 'entry',
        shouldNotify: true,
        notificationType: 'entry',
        distanceMeters: 1500,
      });
    });
  });

  describe('shouldSendReminder', () => {
    it('should return true if reminder interval has elapsed', async () => {
      const userId = 'user-123';
      const incidentId = 'incident-456';
      const lastNotifiedAt = new Date(Date.now() - 35 * 60 * 1000);
      const state: UserPerimeterState = {
        userId,
        incidentId,
        isInside: true,
        distanceMeters: 500,
        enteredAt: new Date(),
        lastNotifiedAt,
        notificationCount: 1,
        createdAt: new Date(),
        updatedAt: new Date(),
      };
      vi.mocked(mockRedisService.hGetAll).mockResolvedValue({});
      vi.mocked(mockUserPerimeterStateRepository.getState).mockResolvedValue(state);
      const shouldSend = await service.shouldSendReminder(userId, incidentId);
      expect(shouldSend).toBe(true);
    });

    it('should return false if reminder interval has not elapsed', async () => {
      const userId = 'user-123';
      const incidentId = 'incident-456';
      const lastNotifiedAt = new Date(Date.now() - 10 * 60 * 1000);
      const state: UserPerimeterState = {
        userId,
        incidentId,
        isInside: true,
        distanceMeters: 500,
        enteredAt: new Date(),
        lastNotifiedAt,
        notificationCount: 1,
        createdAt: new Date(),
        updatedAt: new Date(),
      };
      vi.mocked(mockRedisService.hGetAll).mockResolvedValue({});
      vi.mocked(mockUserPerimeterStateRepository.getState).mockResolvedValue(state);
      const shouldSend = await service.shouldSendReminder(userId, incidentId);
      expect(shouldSend).toBe(false);
    });

    it('should return false if user is not inside', async () => {
      const userId = 'user-123';
      const incidentId = 'incident-456';
      const state: UserPerimeterState = {
        userId,
        incidentId,
        isInside: false,
        distanceMeters: 1500,
        enteredAt: null,
        lastNotifiedAt: null,
        notificationCount: 0,
        createdAt: new Date(),
        updatedAt: new Date(),
      };
      vi.mocked(mockRedisService.hGetAll).mockResolvedValue({});
      vi.mocked(mockUserPerimeterStateRepository.getState).mockResolvedValue(state);
      const shouldSend = await service.shouldSendReminder(userId, incidentId);
      expect(shouldSend).toBe(false);
    });
  });
});
