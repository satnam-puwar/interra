import { getMessaging } from 'firebase-admin/messaging';
import { FirebaseAuthService } from './firebase-auth';
import type { MulticastMessage, Message, BatchResponse } from 'firebase-admin/messaging';

export class FirebaseFCMService {
  private static instance: FirebaseFCMService;

  private constructor() {
    // Ensure Firebase is initialized using existing FirebaseAuthService
    new FirebaseAuthService();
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
      
      const response = await getMessaging().send(message);
      return response;
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Unknown error occurred';
      // Node 16+/TS lib ES2022 supports ErrorOptions.cause
      throw new Error(`Failed to send FCM notification: ${errorMessage}`, { cause: error as Error });
    }
  }

  async sendMulticastNotification(tokens: string[], payload: MulticastMessage): Promise<BatchResponse> {
    try {
      const message: MulticastMessage = {
        ...payload,
        tokens,
      };

      const response = await getMessaging().sendEachForMulticast(message);
      return response;
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Unknown error occurred';
      throw new Error(`Failed to send multicast notification: ${errorMessage}`);
    }
  }
}
