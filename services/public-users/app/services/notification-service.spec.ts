import { describe, it, expect, vi, beforeEach } from 'vitest';
import { NotificationService } from './notification-service';
import type { BatchResponse } from 'firebase-admin/messaging';

// Use vi.hoisted to hoist the mock variables along with the mock factory
const { mockSendNotification, mockSendMulticastNotification, mockGetInstance } = vi.hoisted(() => {
  const mockSendNotification = vi.fn().mockResolvedValue('mock-message-id');
  const mockSendMulticastNotification = vi.fn().mockResolvedValue([]);
  const mockGetInstance = vi.fn(() => ({
    sendNotification: mockSendNotification,
    sendMulticastNotification: mockSendMulticastNotification,
  }));
  return { mockSendNotification, mockSendMulticastNotification, mockGetInstance };
});

vi.mock('../../infrastructure/push-notification/firebase-fcm.service', () => ({
  FirebaseFCMService: {
    getInstance: mockGetInstance,
  },
}));

describe('NotificationService', () => {
  let service: NotificationService;

  beforeEach(() => {
    vi.clearAllMocks();
    service = new NotificationService();
  });

  describe('sendPushNotification', () => {
    it('should send a single push notification', async () => {
      // Arrange
      const deviceToken = 'some-device-token';
      const expectedMessagePayload = {
        notification: {
          title: 'Test Notification',
          body: 'Hello from Firebase!',
        },
        data: {
          type: 'TEST',
          timestamp: expect.any(String),
        },
      };

      // Act
      const result = await service.sendPushNotification(deviceToken);

      // Assert
      expect(mockGetInstance).toHaveBeenCalled();
      expect(mockSendNotification).toHaveBeenCalledWith(deviceToken, expectedMessagePayload);
      expect(result).toBe('mock-message-id');
    });
  });

  describe('sendBulkNotification', () => {
    it('should send a bulk push notification to multiple tokens', async () => {
      // Arrange
      const deviceTokens = ['token-1', 'token-2', 'token-3'];
      const mockBatchResponse: BatchResponse[] = [
        {
          successCount: 3,
          failureCount: 0,
          responses: [{ success: true }, { success: true }, { success: true }],
        },
      ];
      mockSendMulticastNotification.mockResolvedValueOnce(mockBatchResponse);

      const expectedMessagePayload = {
        notification: {
          title: 'Bulk Notification',
          body: 'Hello everyone!',
        },
        data: {
          type: 'BULK',
          timestamp: expect.any(String),
        },
      };

      // Act
      const result = await service.sendBulkNotification(deviceTokens);

      // Assert
      expect(mockGetInstance).toHaveBeenCalled();
      expect(mockSendMulticastNotification).toHaveBeenCalledWith(
        deviceTokens,
        expectedMessagePayload,
      );
      expect(result).toEqual(mockBatchResponse);
    });

    it('should return an empty array if no tokens are provided', async () => {
      // Arrange
      const deviceTokens: string[] = [];

      // Act
      const result = await service.sendBulkNotification(deviceTokens);

      // Assert
      expect(mockSendMulticastNotification).toHaveBeenCalledWith([], expect.any(Object));
      expect(result).toEqual([]);
    });
  });
});
