import type { Incident, UserPerimeterState } from '@domain/interfaces';
import type { IUserPerimeterStateRepository } from '@domain/repositories';
import { UUID } from '@intterra/shared-domain/value-objects';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { PerimeterStateService } from './perimeter-state.service';
import type { RedisService } from '@infrastructure/services/redis.service';

// Mock dependencies
const mockRedisService = {
  getAllFields: vi.fn(),
  setField: vi.fn(),
  expire: vi.fn(),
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
      const userId = '00000000-0000-4000-8000-000000000001';
      const incidentId = new UUID('11111111-1111-4111-8111-111111111111');
      const distanceMeters = 500; // Inside perimeter (radius is 1000m)

      const incident = {
        incidentId,
        tenantId: new UUID('22222222-2222-4222-8222-222222222222'),
        name: 'Test Incident',
        location: 'POINT(-74.0060 40.7128)',
        radiusMeters: 1000,
        status: 'active',
        incidentCreationTimestamp: new Date(),
        createdAt: new Date(),
        updatedAt: new Date(),
      } as unknown as Incident;

      const incidentsWithRadius = [{ incident, distanceMeters }];

      // Mock previous state (user was outside)
      const previousState: UserPerimeterState = {
        userId: new UUID(userId),
        incidentId,
        isInside: false,
        distanceMeters: 1500,
        enteredAt: null,
        lastNotifiedAt: null,
        notificationCount: 0,
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      vi.mocked(mockRedisService.getAllFields).mockResolvedValue({});
      vi.mocked(mockUserPerimeterStateRepository.getState).mockResolvedValue(previousState);
      vi.mocked(mockUserPerimeterStateRepository.upsertState).mockResolvedValue(previousState);

      const transitions = await service.checkPerimeterTransition(new UUID(userId), incidentsWithRadius);

      expect(transitions).toHaveLength(1);
      expect(transitions[0]).toMatchObject({
        userId,
        incidentId: incidentId.attributes.value,
        transitionType: 'entry',
        shouldNotify: true,
        notificationType: 'entry',
        distanceMeters,
      });
    });

    it('should detect exit transition (inside -> outside)', async () => {
      const userId = '00000000-0000-4000-8000-000000000002';
      const incidentId = new UUID('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa');
      const distanceMeters = 1500; // Outside perimeter (radius is 1000m)

      const incident = {
        incidentId,
        tenantId: new UUID('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'),
        name: 'Test Incident',
        location: 'POINT(-74.0060 40.7128)',
        radiusMeters: 1000,
        status: 'active',
        incidentCreationTimestamp: new Date(),
        createdAt: new Date(),
        updatedAt: new Date(),
      } as unknown as Incident;

      const incidentsWithRadius = [{ incident, distanceMeters }];

      // Mock previous state (user was inside)
      const previousState: UserPerimeterState = {
        userId: new UUID(userId),
        incidentId,
        isInside: true,
        distanceMeters: 500,
        enteredAt: new Date(),
        lastNotifiedAt: new Date(),
        notificationCount: 1,
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      vi.mocked(mockRedisService.getAllFields).mockResolvedValue({});
      vi.mocked(mockUserPerimeterStateRepository.getState).mockResolvedValue(previousState);
      vi.mocked(mockUserPerimeterStateRepository.upsertState).mockResolvedValue(previousState);

      const transitions = await service.checkPerimeterTransition(new UUID(userId), incidentsWithRadius);

      expect(transitions).toHaveLength(1);
      expect(transitions[0]).toMatchObject({
        userId,
        incidentId: incidentId.attributes.value,
        transitionType: 'exit',
        shouldNotify: false,
        notificationType: undefined,
        distanceMeters,
      });
    });

    it('should detect stay_inside transition and send reminder if interval elapsed', async () => {
      const userId = '00000000-0000-4000-8000-000000000003';
      const incidentId = new UUID('33333333-3333-4333-8333-333333333333');
      const distanceMeters = 500; // Inside perimeter

      const incident = {
        incidentId,
        tenantId: new UUID('44444444-4444-4444-8444-444444444444'),
        name: 'Test Incident',
        location: 'POINT(-74.0060 40.7128)',
        radiusMeters: 1000,
        status: 'active',
        incidentCreationTimestamp: new Date(),
        createdAt: new Date(),
        updatedAt: new Date(),
      } as unknown as Incident;

      const incidentsWithRadius = [{ incident, distanceMeters }];

      // Mock previous state (user was inside, last notified 35 minutes ago)
      const lastNotifiedAt = new Date(Date.now() - 35 * 60 * 1000); // 35 minutes ago
      const previousState: UserPerimeterState = {
        userId: new UUID(userId),
        incidentId,
        isInside: true,
        distanceMeters: 600,
        enteredAt: new Date(Date.now() - 60 * 60 * 1000), // 1 hour ago
        lastNotifiedAt,
        notificationCount: 1,
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      vi.mocked(mockRedisService.getAllFields).mockResolvedValue({});
      vi.mocked(mockUserPerimeterStateRepository.getState).mockResolvedValue(previousState);
      vi.mocked(mockUserPerimeterStateRepository.upsertState).mockResolvedValue(previousState);

      const transitions = await service.checkPerimeterTransition(new UUID(userId), incidentsWithRadius);

      expect(transitions).toHaveLength(1);
      expect(transitions[0]).toMatchObject({
        userId,
        incidentId: incidentId.attributes.value,
        transitionType: 'stay_inside',
        shouldNotify: true,
        notificationType: 'reminder_inside',
        distanceMeters,
      });
    });

    it('should not send reminder if interval has not elapsed', async () => {
      const userId = '00000000-0000-4000-8000-000000000004';
      const incidentId = new UUID('55555555-5555-4555-8555-555555555555');
      const distanceMeters = 500; // Inside perimeter

      const incident = {
        incidentId,
        tenantId: new UUID('66666666-6666-4666-8666-666666666666'),
        name: 'Test Incident',
        location: 'POINT(-74.0060 40.7128)',
        radiusMeters: 1000,
        status: 'active',
        incidentCreationTimestamp: new Date(),
        createdAt: new Date(),
        updatedAt: new Date(),
      } as unknown as Incident;

      const incidentsWithRadius = [{ incident, distanceMeters }];

      // Mock previous state (user was inside, last notified 10 minutes ago)
      const lastNotifiedAt = new Date(Date.now() - 10 * 60 * 1000); // 10 minutes ago
      const previousState: UserPerimeterState = {
        userId: new UUID(userId),
        incidentId,
        isInside: true,
        distanceMeters: 600,
        enteredAt: new Date(Date.now() - 60 * 60 * 1000), // 1 hour ago
        lastNotifiedAt,
        notificationCount: 1,
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      vi.mocked(mockRedisService.getAllFields).mockResolvedValue({});
      vi.mocked(mockUserPerimeterStateRepository.getState).mockResolvedValue(previousState);
      vi.mocked(mockUserPerimeterStateRepository.upsertState).mockResolvedValue(previousState);

      const transitions = await service.checkPerimeterTransition(new UUID(userId), incidentsWithRadius);

      expect(transitions).toHaveLength(1);
      expect(transitions[0]).toMatchObject({
        userId,
        incidentId: incidentId.attributes.value,
        transitionType: 'stay_inside',
        shouldNotify: false,
        notificationType: undefined,
        distanceMeters,
      });
    });

    it('should handle multiple incidents independently', async () => {
      const userId = '00000000-0000-4000-8000-000000000005';

      const incident1 = {
        incidentId: new UUID('77777777-7777-4777-8777-777777777777'),
        tenantId: new UUID('88888888-8888-4888-8888-888888888888'),
        name: 'Test Incident 1',
        location: 'POINT(-74.0060 40.7128)',
        radiusMeters: 1000,
        status: 'active',
        incidentCreationTimestamp: new Date(),
        createdAt: new Date(),
        updatedAt: new Date(),
      } as unknown as Incident;

      const incident2 = {
        incidentId: new UUID('99999999-9999-4999-8999-999999999999'),
        tenantId: new UUID('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaab'),
        name: 'Test Incident 2',
        location: 'POINT(-74.0060 40.7128)',
        radiusMeters: 2000,
        status: 'active',
        incidentCreationTimestamp: new Date(),
        createdAt: new Date(),
        updatedAt: new Date(),
      } as unknown as Incident;

      const incidentsWithRadius = [
        { incident: incident1, distanceMeters: 500 }, // Inside incident 1
        { incident: incident2, distanceMeters: 1500 }, // Inside incident 2
      ];

      // Mock no previous state for both incidents
      vi.mocked(mockRedisService.getAllFields).mockResolvedValue({});
      vi.mocked(mockUserPerimeterStateRepository.getState).mockResolvedValue(null);
      vi.mocked(mockUserPerimeterStateRepository.upsertState).mockImplementation(async state => {
        await Promise.resolve();
        return {
          ...state,
          createdAt: new Date(),
          updatedAt: new Date(),
        } as UserPerimeterState;
      });

      const transitions = await service.checkPerimeterTransition(new UUID(userId), incidentsWithRadius);

      expect(transitions).toHaveLength(2);

      // Both should be entry transitions
      expect(transitions[0]).toMatchObject({
        userId,
        incidentId: incident1.incidentId.attributes.value,
        transitionType: 'entry',
        shouldNotify: true,
        notificationType: 'entry',
        distanceMeters: 500,
      });

      expect(transitions[1]).toMatchObject({
        userId,
        incidentId: incident2.incidentId.attributes.value,
        transitionType: 'entry',
        shouldNotify: true,
        notificationType: 'entry',
        distanceMeters: 1500,
      });
    });

    it('should treat exact boundary as inside (distanceMeters === radiusMeters)', async () => {
      const userId = '00000000-0000-4000-8000-000000000009';
      const incidentId = new UUID('cccccccc-cccc-4ccc-8ccc-cccccccccccc');
      const radiusMeters = 1000;
      const distanceMeters = radiusMeters; // Exactly on boundary

      const incident = {
        incidentId,
        tenantId: new UUID('dddddddd-dddd-4ddd-8ddd-dddddddddddd'),
        name: 'Test Incident',
        location: 'POINT(-74.0060 40.7128)',
        radiusMeters,
        status: 'active',
        incidentCreationTimestamp: new Date(),
        createdAt: new Date(),
        updatedAt: new Date(),
      } as unknown as Incident;

      const incidentsWithRadius = [{ incident, distanceMeters }];

      // Mock previous state (user was outside)
      const previousState: UserPerimeterState = {
        userId: new UUID(userId),
        incidentId,
        isInside: false,
        distanceMeters: 1500,
        enteredAt: null,
        lastNotifiedAt: null,
        notificationCount: 0,
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      vi.mocked(mockRedisService.getAllFields).mockResolvedValue({});
      vi.mocked(mockUserPerimeterStateRepository.getState).mockResolvedValue(previousState);
      vi.mocked(mockUserPerimeterStateRepository.upsertState).mockResolvedValue(previousState);

      const transitions = await service.checkPerimeterTransition(new UUID(userId), incidentsWithRadius);

      expect(transitions).toHaveLength(1);
      expect(transitions[0]).toMatchObject({
        userId,
        incidentId: incidentId.attributes.value,
        transitionType: 'entry',
        shouldNotify: true,
        notificationType: 'entry',
        distanceMeters,
      });
    });

    it('should skip invalid distance values (NaN)', async () => {
      const userId = '00000000-0000-4000-8000-00000000000a';
      const incidentId = new UUID('eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee');

      const incident = {
        incidentId,
        tenantId: new UUID('ffffffff-ffff-4fff-8fff-ffffffffffff'),
        name: 'Test Incident',
        location: 'POINT(-74.0060 40.7128)',
        radiusMeters: 1000,
        status: 'active',
        incidentCreationTimestamp: new Date(),
        createdAt: new Date(),
        updatedAt: new Date(),
      } as unknown as Incident;

      const incidentsWithRadius = [{ incident, distanceMeters: Number.NaN }];

      const transitions = await service.checkPerimeterTransition(new UUID(userId), incidentsWithRadius);

      expect(transitions).toHaveLength(0);
      expect(mockUserPerimeterStateRepository.getState).not.toHaveBeenCalled();
      expect(mockUserPerimeterStateRepository.upsertState).not.toHaveBeenCalled();
    });

    it('should skip invalid distance values (Infinity)', async () => {
      const userId = '00000000-0000-4000-8000-00000000000b';
      const incidentId = new UUID('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaab');

      const incident = {
        incidentId,
        tenantId: new UUID('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbc'),
        name: 'Test Incident',
        location: 'POINT(-74.0060 40.7128)',
        radiusMeters: 1000,
        status: 'active',
        incidentCreationTimestamp: new Date(),
        createdAt: new Date(),
        updatedAt: new Date(),
      } as unknown as Incident;

      const incidentsWithRadius = [{ incident, distanceMeters: Number.POSITIVE_INFINITY }];

      const transitions = await service.checkPerimeterTransition(new UUID(userId), incidentsWithRadius);

      expect(transitions).toHaveLength(0);
      expect(mockUserPerimeterStateRepository.getState).not.toHaveBeenCalled();
      expect(mockUserPerimeterStateRepository.upsertState).not.toHaveBeenCalled();
    });

    it('should skip invalid distance values (negative)', async () => {
      const userId = '00000000-0000-4000-8000-00000000000c';
      const incidentId = new UUID('cccccccc-cccc-4ccc-8ccc-cccccccccccc');

      const incident = {
        incidentId,
        tenantId: new UUID('dddddddd-dddd-4ddd-8ddd-dddddddddddd'),
        name: 'Test Incident',
        location: 'POINT(-74.0060 40.7128)',
        radiusMeters: 1000,
        status: 'active',
        incidentCreationTimestamp: new Date(),
        createdAt: new Date(),
        updatedAt: new Date(),
      } as unknown as Incident;

      const incidentsWithRadius = [{ incident, distanceMeters: -100 }];

      const transitions = await service.checkPerimeterTransition(new UUID(userId), incidentsWithRadius);

      expect(transitions).toHaveLength(0);
      expect(mockUserPerimeterStateRepository.getState).not.toHaveBeenCalled();
      expect(mockUserPerimeterStateRepository.upsertState).not.toHaveBeenCalled();
    });

    it('should handle mixed valid and invalid distances', async () => {
      const userId = '00000000-0000-4000-8000-00000000000d';

      const incident1 = {
        incidentId: new UUID('11111111-1111-4111-8111-111111111111'),
        tenantId: new UUID('22222222-2222-4222-8222-222222222222'),
        name: 'Test Incident 1',
        location: 'POINT(-74.0060 40.7128)',
        radiusMeters: 1000,
        status: 'active',
        incidentCreationTimestamp: new Date(),
        createdAt: new Date(),
        updatedAt: new Date(),
      } as unknown as Incident;

      const incident2 = {
        incidentId: new UUID('33333333-3333-4333-8333-333333333333'),
        tenantId: new UUID('44444444-4444-4444-8444-444444444444'),
        name: 'Test Incident 2',
        location: 'POINT(-74.0060 40.7128)',
        radiusMeters: 2000,
        status: 'active',
        incidentCreationTimestamp: new Date(),
        createdAt: new Date(),
        updatedAt: new Date(),
      } as unknown as Incident;

      const incidentsWithRadius = [
        { incident: incident1, distanceMeters: 500 }, // Valid
        { incident: incident2, distanceMeters: Number.NaN }, // Invalid - should be skipped
        { incident: incident1, distanceMeters: 1500 }, // Valid (outside)
      ];

      vi.mocked(mockRedisService.getAllFields).mockResolvedValue({});
      vi.mocked(mockUserPerimeterStateRepository.getState).mockResolvedValue(null);
      vi.mocked(mockUserPerimeterStateRepository.upsertState).mockImplementation(async state => {
        await Promise.resolve();
        return {
          ...state,
          createdAt: new Date(),
          updatedAt: new Date(),
        } as UserPerimeterState;
      });

      const transitions = await service.checkPerimeterTransition(new UUID(userId), incidentsWithRadius);

      // Should only process 2 valid incidents (the NaN one is skipped)
      expect(transitions).toHaveLength(2);
      expect(transitions[0].incidentId).toBe(incident1.incidentId.attributes.value);
      expect(transitions[1].incidentId).toBe(incident1.incidentId.attributes.value);
    });
  });

  describe('shouldSendReminder', () => {
    it('should return true if reminder interval has elapsed', async () => {
      const userId = '00000000-0000-4000-8000-000000000006';
      const incidentId = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaad';

      const lastNotifiedAt = new Date(Date.now() - 35 * 60 * 1000); // 35 minutes ago
      const state: UserPerimeterState = {
        userId: new UUID(userId),
        incidentId: new UUID(incidentId),
        isInside: true,
        distanceMeters: 500,
        enteredAt: new Date(),
        lastNotifiedAt,
        notificationCount: 1,
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      vi.mocked(mockRedisService.getAllFields).mockResolvedValue({});
      vi.mocked(mockUserPerimeterStateRepository.getState).mockResolvedValue(state);

      const shouldSend = await service.shouldSendReminder(new UUID(userId), new UUID(incidentId));
      expect(shouldSend).toBe(true);
    });

    it('should return false if reminder interval has not elapsed', async () => {
      const userId = '00000000-0000-4000-8000-000000000007';
      const incidentId = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaae';

      const lastNotifiedAt = new Date(Date.now() - 10 * 60 * 1000); // 10 minutes ago
      const state: UserPerimeterState = {
        userId: new UUID(userId),
        incidentId: new UUID(incidentId),
        isInside: true,
        distanceMeters: 500,
        enteredAt: new Date(),
        lastNotifiedAt,
        notificationCount: 1,
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      vi.mocked(mockRedisService.getAllFields).mockResolvedValue({});
      vi.mocked(mockUserPerimeterStateRepository.getState).mockResolvedValue(state);

      const shouldSend = await service.shouldSendReminder(new UUID(userId), new UUID(incidentId));
      expect(shouldSend).toBe(false);
    });

    it('should return false if user is not inside', async () => {
      const userId = '00000000-0000-4000-8000-000000000008';
      const incidentId = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaf';

      const state: UserPerimeterState = {
        userId: new UUID(userId),
        incidentId: new UUID(incidentId),
        isInside: false,
        distanceMeters: 1500,
        enteredAt: null,
        lastNotifiedAt: null,
        notificationCount: 0,
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      vi.mocked(mockRedisService.getAllFields).mockResolvedValue({});
      vi.mocked(mockUserPerimeterStateRepository.getState).mockResolvedValue(state);

      const shouldSend = await service.shouldSendReminder(new UUID(userId), new UUID(incidentId));
      expect(shouldSend).toBe(false);
    });

    it('should handle clock skew (future timestamp) by clamping to 0', async () => {
      const userId = '00000000-0000-4000-8000-00000000000e';
      const incidentId = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';

      // Simulate clock skew: lastNotifiedAt is in the future
      const lastNotifiedAt = new Date(Date.now() + 10 * 60 * 1000); // 10 minutes in the future
      const state: UserPerimeterState = {
        userId: new UUID(userId),
        incidentId: new UUID(incidentId),
        isInside: true,
        distanceMeters: 500,
        enteredAt: new Date(),
        lastNotifiedAt,
        notificationCount: 1,
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      vi.mocked(mockRedisService.getAllFields).mockResolvedValue({});
      vi.mocked(mockUserPerimeterStateRepository.getState).mockResolvedValue(state);

      const shouldSend = await service.shouldSendReminder(new UUID(userId), new UUID(incidentId));
      // With clock skew, clamped time is 0, which is < reminderIntervalMs, so should return false
      expect(shouldSend).toBe(false);
    });

    it('should handle clock skew correctly when time difference is exactly 0', async () => {
      const userId = '00000000-0000-4000-8000-00000000000f';
      const incidentId = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaab';

      // Simulate lastNotifiedAt exactly at current time (edge case)
      const now = Date.now();
      const lastNotifiedAt = new Date(now);
      const state: UserPerimeterState = {
        userId: new UUID(userId),
        incidentId: new UUID(incidentId),
        isInside: true,
        distanceMeters: 500,
        enteredAt: new Date(),
        lastNotifiedAt,
        notificationCount: 1,
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      vi.mocked(mockRedisService.getAllFields).mockResolvedValue({});
      vi.mocked(mockUserPerimeterStateRepository.getState).mockResolvedValue(state);

      const shouldSend = await service.shouldSendReminder(new UUID(userId), new UUID(incidentId));
      // Time difference is 0 (or very small), which is < reminderIntervalMs, so should return false
      expect(shouldSend).toBe(false);
    });
  });
});
