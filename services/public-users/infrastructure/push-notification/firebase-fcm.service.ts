import { getMessaging } from 'firebase-admin/messaging';
import { FirebaseAuthService } from '@app/services/firebase-auth';
import type { MulticastMessage, Message, BatchResponse, Messaging } from 'firebase-admin/messaging';

export class FirebaseFCMService {
  private static instance: FirebaseFCMService;
  private readonly messaging: Messaging;

  private constructor() {
    // Ensure Firebase is initialized using existing FirebaseAuthService
    new FirebaseAuthService();
    this.messaging = getMessaging();
  }

  public static getInstance(): FirebaseFCMService {
    if (!FirebaseFCMService.instance) {
      FirebaseFCMService.instance = new FirebaseFCMService();
    }
    return FirebaseFCMService.instance;
  }

  async sendNotification(
    token: string,
    payload: Omit<Message, 'token' | 'topic' | 'condition'>
  ): Promise<string> {
    try {
      const message: Message = {
        ...payload,
        token, // ensure the explicit token param wins
      };

      const response = await this.messaging.send(message);
      return response;
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Unknown error occurred';
      // Node 16+/TS lib ES2022 supports ErrorOptions.cause
      throw new Error(`Failed to send FCM notification: ${errorMessage}`, { cause: error as Error });
    }
  }

  async sendMulticastNotification(
    tokens: string[],
    payload: Omit<MulticastMessage, "tokens">
  ): Promise<BatchResponse[]> {
    if (!tokens.length) {
      return [];
    }

    const CHUNK_SIZE = 500; // FCM limit
    const chunks: string[][] = [];

    for (let i = 0; i < tokens.length; i += CHUNK_SIZE) {
      chunks.push(tokens.slice(i, i + CHUNK_SIZE));
    }

    const results: BatchResponse[] = [];

    for (const chunk of chunks) {
      const message: MulticastMessage = {
        ...payload,
        tokens: chunk,
      };

      try {
        const res = await this.messaging.sendEachForMulticast(message);

        if (res.failureCount > 0) {
          res.responses.forEach((r, idx) => {
            if (!r.success) {
              console.error(
                `Failed to send to token ${chunk[idx]}: ${r.error?.message}`
              );
            }
          });
        }
        results.push(res);
      } catch (err) {
        const errorMessage =
          err instanceof Error ? err.message : "Unknown error occurred";
        console.error(
          `Chunk failed (${chunk.length}): ${errorMessage}`
        );
      }
    }

    return results;
  }
}
