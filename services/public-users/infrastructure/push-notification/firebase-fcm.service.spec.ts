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
      expect(mockSendEachForMulticast).toHaveBeenCalledWith(
        expect.objectContaining({ tokens: expect.any(Array) }),
      );
      expect(mockSendEachForMulticast).toHaveBeenNthCalledWith(
        1,
        expect.objectContaining({ tokens: tokens.slice(0, 500) }),
      );
      expect(mockSendEachForMulticast).toHaveBeenNthCalledWith(
        2,
        expect.objectContaining({ tokens: tokens.slice(500, 600) }),
      );
    });

    it('should return empty array if no tokens provided', async () => {
      const results = await service.sendMulticastNotification([], {
        notification: { title: 'Empty', body: 'No tokens' },
      });

      expect(results).toEqual([]);
      expect(mockSendEachForMulticast).not.toHaveBeenCalled();
    });

    // --- New test case for partial failures (covers lines 68-73) ---
    it('should log failures for individual tokens in a multicast batch', async () => {
      const mockBatchWithFailures: BatchResponse = {
        successCount: 1,
        failureCount: 1,
        responses: [
          { success: true },
          {
            success: false,
            error: {
              code: 'messaging/invalid-argument',
              message: 'Invalid token',
              toJSON: function (): object {
                throw new Error('Function not implemented.');
              },
            },
          },
        ],
      };

      mockSendEachForMulticast.mockResolvedValue(mockBatchWithFailures);

      const payload: Omit<MulticastMessage, 'tokens'> = {
        notification: { title: 'Partial Failure', body: 'Some failed' },
      };
      const tokens = ['valid-token', 'invalid-token'];

      // Spy on console.error to check if it's called
      const consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => {
        return;
      });

      const results = await service.sendMulticastNotification(tokens, payload);

      expect(results).toHaveLength(1);
      expect(results[0]).toEqual(mockBatchWithFailures);
      expect(consoleErrorSpy).toHaveBeenCalledTimes(1);
      expect(consoleErrorSpy).toHaveBeenCalledWith(
        'Failed to send to token invalid-token: Invalid token',
      );

      consoleErrorSpy.mockRestore(); // Restore original console.error
    });

    // --- New test case for chunk-level errors (covers lines 76-78) ---
    it('should log an error if a multicast chunk fails entirely', async () => {
      const errorMessage = 'Network error during FCM multicast';
      mockSendEachForMulticast.mockRejectedValue(new Error(errorMessage));

      const payload: Omit<MulticastMessage, 'tokens'> = {
        notification: { title: 'Chunk Failure', body: 'Whole chunk failed' },
      };
      const tokens = ['token-1', 'token-2'];

      // Spy on console.error
      const consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => {
        return;
      });

      const results = await service.sendMulticastNotification(tokens, payload);

      expect(results).toHaveLength(0); // No results are pushed if the chunk fails
      expect(consoleErrorSpy).toHaveBeenCalledTimes(1);
      expect(consoleErrorSpy).toHaveBeenCalledWith(`Chunk failed (2): ${errorMessage}`);

      consoleErrorSpy.mockRestore(); // Restore original console.error
    });
  });
});
