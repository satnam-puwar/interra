import { FirebaseFCMService } from './firebase-fcm.service';

export class NotificationService {
  private fcmService: FirebaseFCMService;

  constructor() {
    this.fcmService = FirebaseFCMService.getInstance();
  }

  async sendPushNotification(deviceToken: string) {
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

  async sendBulkNotification(deviceTokens: string[]) {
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
