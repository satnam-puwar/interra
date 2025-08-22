import { FirebaseFCMService } from '@infrastructure/push-notification/firebase-fcm.service';
import type { BatchResponse } from 'firebase-admin/messaging';

export class NotificationService {
  private readonly fcmService: FirebaseFCMService;

  constructor() {
    this.fcmService = FirebaseFCMService.getInstance();
  }

  async sendPushNotification(deviceToken: string): Promise<string> {
    const message = {
      notification: {
        title: 'Test Notification',
        body: 'Hello from Firebase!',
      },
      data: {
        type: 'TEST',
        timestamp: Date.now().toString(),
      },
    };

    return await this.fcmService.sendNotification(deviceToken, message);
  }

  async sendBulkNotification(deviceTokens: string[]): Promise<BatchResponse[]> {
    const message = {
      notification: {
        title: 'Bulk Notification',
        body: 'Hello everyone!',
      },
      data: {
        type: 'BULK',
        timestamp: Date.now().toString(),
      },
    };

    return await this.fcmService.sendMulticastNotification(deviceTokens, message);
  }
}
