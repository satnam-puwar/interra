"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const vitest_1 = require("vitest");
const perimeter_state_service_js_1 = require("./perimeter-state.service.js");
// Mock dependencies
const mockRedisService = {
    hGetAll: vitest_1.vi.fn(),
    hSet: vitest_1.vi.fn(),
    client: {
        expire: vitest_1.vi.fn(),
    },
};
const mockUserPerimeterStateRepository = {
    getState: vitest_1.vi.fn(),
    upsertState: vitest_1.vi.fn(),
};
(0, vitest_1.describe)('PerimeterStateService', () => {
    let service;
    (0, vitest_1.beforeEach)(() => {
        vitest_1.vi.clearAllMocks();
        service = new perimeter_state_service_js_1.PerimeterStateService(mockRedisService, mockUserPerimeterStateRepository);
    });
    (0, vitest_1.describe)('checkPerimeterTransition', () => {
        (0, vitest_1.it)('should detect entry transition (outside -> inside)', async () => {
            const userId = 'user-123';
            const incidentId = 'incident-456';
            const distanceMeters = 500; // Inside perimeter (radius is 1000m)
            const incident = {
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
            // Mock previous state (user was outside)
            const previousState = {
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
            vitest_1.vi.mocked(mockRedisService.hGetAll).mockResolvedValue({});
            vitest_1.vi.mocked(mockUserPerimeterStateRepository.getState).mockResolvedValue(previousState);
            vitest_1.vi.mocked(mockUserPerimeterStateRepository.upsertState).mockResolvedValue(previousState);
            const transitions = await service.checkPerimeterTransition(userId, incidentsWithRadius);
            (0, vitest_1.expect)(transitions).toHaveLength(1);
            (0, vitest_1.expect)(transitions[0]).toMatchObject({
                userId,
                incidentId,
                transitionType: 'entry',
                shouldNotify: true,
                notificationType: 'entry',
                distanceMeters,
            });
        });
        (0, vitest_1.it)('should detect exit transition (inside -> outside)', async () => {
            const userId = 'user-123';
            const incidentId = 'incident-456';
            const distanceMeters = 1500; // Outside perimeter (radius is 1000m)
            const incident = {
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
            // Mock previous state (user was inside)
            const previousState = {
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
            vitest_1.vi.mocked(mockRedisService.hGetAll).mockResolvedValue({});
            vitest_1.vi.mocked(mockUserPerimeterStateRepository.getState).mockResolvedValue(previousState);
            vitest_1.vi.mocked(mockUserPerimeterStateRepository.upsertState).mockResolvedValue(previousState);
            const transitions = await service.checkPerimeterTransition(userId, incidentsWithRadius);
            (0, vitest_1.expect)(transitions).toHaveLength(1);
            (0, vitest_1.expect)(transitions[0]).toMatchObject({
                userId,
                incidentId,
                transitionType: 'exit',
                shouldNotify: false,
                notificationType: undefined,
                distanceMeters,
            });
        });
        (0, vitest_1.it)('should detect stay_inside transition and send reminder if interval elapsed', async () => {
            const userId = 'user-123';
            const incidentId = 'incident-456';
            const distanceMeters = 500; // Inside perimeter
            const incident = {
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
            // Mock previous state (user was inside, last notified 35 minutes ago)
            const lastNotifiedAt = new Date(Date.now() - 35 * 60 * 1000); // 35 minutes ago
            const previousState = {
                userId,
                incidentId,
                isInside: true,
                distanceMeters: 600,
                enteredAt: new Date(Date.now() - 60 * 60 * 1000), // 1 hour ago
                lastNotifiedAt,
                notificationCount: 1,
                createdAt: new Date(),
                updatedAt: new Date(),
            };
            vitest_1.vi.mocked(mockRedisService.hGetAll).mockResolvedValue({});
            vitest_1.vi.mocked(mockUserPerimeterStateRepository.getState).mockResolvedValue(previousState);
            vitest_1.vi.mocked(mockUserPerimeterStateRepository.upsertState).mockResolvedValue(previousState);
            const transitions = await service.checkPerimeterTransition(userId, incidentsWithRadius);
            (0, vitest_1.expect)(transitions).toHaveLength(1);
            (0, vitest_1.expect)(transitions[0]).toMatchObject({
                userId,
                incidentId,
                transitionType: 'stay_inside',
                shouldNotify: true,
                notificationType: 'reminder_inside',
                distanceMeters,
            });
        });
        (0, vitest_1.it)('should not send reminder if interval has not elapsed', async () => {
            const userId = 'user-123';
            const incidentId = 'incident-456';
            const distanceMeters = 500; // Inside perimeter
            const incident = {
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
            // Mock previous state (user was inside, last notified 10 minutes ago)
            const lastNotifiedAt = new Date(Date.now() - 10 * 60 * 1000); // 10 minutes ago
            const previousState = {
                userId,
                incidentId,
                isInside: true,
                distanceMeters: 600,
                enteredAt: new Date(Date.now() - 60 * 60 * 1000), // 1 hour ago
                lastNotifiedAt,
                notificationCount: 1,
                createdAt: new Date(),
                updatedAt: new Date(),
            };
            vitest_1.vi.mocked(mockRedisService.hGetAll).mockResolvedValue({});
            vitest_1.vi.mocked(mockUserPerimeterStateRepository.getState).mockResolvedValue(previousState);
            vitest_1.vi.mocked(mockUserPerimeterStateRepository.upsertState).mockResolvedValue(previousState);
            const transitions = await service.checkPerimeterTransition(userId, incidentsWithRadius);
            (0, vitest_1.expect)(transitions).toHaveLength(1);
            (0, vitest_1.expect)(transitions[0]).toMatchObject({
                userId,
                incidentId,
                transitionType: 'stay_inside',
                shouldNotify: false,
                notificationType: undefined,
                distanceMeters,
            });
        });
        (0, vitest_1.it)('should handle multiple incidents independently', async () => {
            const userId = 'user-123';
            const incident1 = {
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
            const incident2 = {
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
                { incident: incident1, distanceMeters: 500 }, // Inside incident 1
                { incident: incident2, distanceMeters: 1500 }, // Inside incident 2
            ];
            // Mock no previous state for both incidents
            vitest_1.vi.mocked(mockRedisService.hGetAll).mockResolvedValue({});
            vitest_1.vi.mocked(mockUserPerimeterStateRepository.getState).mockResolvedValue(null);
            vitest_1.vi.mocked(mockUserPerimeterStateRepository.upsertState).mockImplementation(async (state) => ({
                ...state,
                createdAt: new Date(),
                updatedAt: new Date(),
            }));
            const transitions = await service.checkPerimeterTransition(userId, incidentsWithRadius);
            (0, vitest_1.expect)(transitions).toHaveLength(2);
            // Both should be entry transitions
            (0, vitest_1.expect)(transitions[0]).toMatchObject({
                userId,
                incidentId: 'incident-1',
                transitionType: 'entry',
                shouldNotify: true,
                notificationType: 'entry',
                distanceMeters: 500,
            });
            (0, vitest_1.expect)(transitions[1]).toMatchObject({
                userId,
                incidentId: 'incident-2',
                transitionType: 'entry',
                shouldNotify: true,
                notificationType: 'entry',
                distanceMeters: 1500,
            });
        });
    });
    (0, vitest_1.describe)('shouldSendReminder', () => {
        (0, vitest_1.it)('should return true if reminder interval has elapsed', async () => {
            const userId = 'user-123';
            const incidentId = 'incident-456';
            const lastNotifiedAt = new Date(Date.now() - 35 * 60 * 1000); // 35 minutes ago
            const state = {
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
            vitest_1.vi.mocked(mockRedisService.hGetAll).mockResolvedValue({});
            vitest_1.vi.mocked(mockUserPerimeterStateRepository.getState).mockResolvedValue(state);
            const shouldSend = await service.shouldSendReminder(userId, incidentId);
            (0, vitest_1.expect)(shouldSend).toBe(true);
        });
        (0, vitest_1.it)('should return false if reminder interval has not elapsed', async () => {
            const userId = 'user-123';
            const incidentId = 'incident-456';
            const lastNotifiedAt = new Date(Date.now() - 10 * 60 * 1000); // 10 minutes ago
            const state = {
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
            vitest_1.vi.mocked(mockRedisService.hGetAll).mockResolvedValue({});
            vitest_1.vi.mocked(mockUserPerimeterStateRepository.getState).mockResolvedValue(state);
            const shouldSend = await service.shouldSendReminder(userId, incidentId);
            (0, vitest_1.expect)(shouldSend).toBe(false);
        });
        (0, vitest_1.it)('should return false if user is not inside', async () => {
            const userId = 'user-123';
            const incidentId = 'incident-456';
            const state = {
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
            vitest_1.vi.mocked(mockRedisService.hGetAll).mockResolvedValue({});
            vitest_1.vi.mocked(mockUserPerimeterStateRepository.getState).mockResolvedValue(state);
            const shouldSend = await service.shouldSendReminder(userId, incidentId);
            (0, vitest_1.expect)(shouldSend).toBe(false);
        });
    });
});
