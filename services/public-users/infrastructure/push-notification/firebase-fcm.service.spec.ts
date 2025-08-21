import { describe, it, expect, vi, beforeEach } from 'vitest';
import { FirebaseFCMService } from './firebase-fcm.service'; // adjust path
import type { Message, MulticastMessage, BatchResponse, Messaging } from 'firebase-admin/messaging';

// --- Mocks ---
const { mockSend, mockSendEachForMulticast } = vi.hoisted(() => ({
  mockSend: vi.fn().mockResolvedValue('mock-message-id'),
  mockSendEachForMulticast: vi.fn().mockResolvedValue({
    successCount: 1,
    failureCount: 0,
    responses: [{ success: true }],
  }),
}));

vi.mock('firebase-admin/messaging', (): { getMessaging: () => Messaging } => {
  return {
    getMessaging: (): Messaging =>
      ({
        send: mockSend,
        sendEachForMulticast: mockSendEachForMulticast,
      }) as unknown as Messaging,
  };
});

// Prevent real Firebase initialization when the service under test constructs FirebaseAuthService
vi.mock('@app/services/firebase-auth', () => ({
  FirebaseAuthService: vi.fn(), // no-op constructor
}));

describe('FirebaseFCMService', () => {
  let service: FirebaseFCMService;

  beforeEach(() => {
    vi.clearAllMocks();
    service = FirebaseFCMService.getInstance();
  });

  describe('sendNotification', () => {
    it('should send a notification successfully', async () => {
      mockSend.mockResolvedValue('mock-message-id');

      const payload: Omit<Message, 'token' | 'topic' | 'condition'> = {
        notification: { title: 'Test', body: 'Hello' },
      };

      const result = await service.sendNotification('fake-token', payload);

      expect(result).toBe('mock-message-id');
      expect(mockSend).toHaveBeenCalledWith({
        notification: { title: 'Test', body: 'Hello' },
        token: 'fake-token',
      });
    });

    it('should throw error if sending fails', async () => {
      mockSend.mockRejectedValue(new Error('FCM error'));

      const payload: Omit<Message, 'token' | 'topic' | 'condition'> = {
        notification: { title: 'Test', body: 'Hello' },
      };

      await expect(service.sendNotification('fake-token', payload)).rejects.toThrow(
        'Failed to send FCM notification: FCM error',
      );
    });
  });

  describe('sendMulticastNotification', () => {
    it('should send notifications in chunks', async () => {
      const mockBatch: BatchResponse = {
        successCount: 2,
        failureCount: 0,
        responses: [{ success: true }, { success: true }],
      };

      mockSendEachForMulticast.mockResolvedValue(mockBatch);

      const payload: Omit<MulticastMessage, 'tokens'> = {
        notification: { title: 'Bulk', body: 'Hi all' },
      };

      const tokens = Array.from({ length: 600 }, (_, i) => `token-${i}`);
      const results = await service.sendMulticastNotification(tokens, payload);

      expect(results).toHaveLength(2); // 600 tokens => 2 chunks of 500 & 100
      expect(mockSendEachForMulticast).toHaveBeenCalledTimes(2);
    });

    it('should return empty array if no tokens provided', async () => {
      const results = await service.sendMulticastNotification([], {
        notification: { title: 'Empty', body: 'No tokens' },
      });

      expect(results).toEqual([]);
      expect(mockSendEachForMulticast).not.toHaveBeenCalled();
    });
  });
});
