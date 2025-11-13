import type { NotificationJobEvent } from '../types/notification-events';

export interface INotificationPublisher {
  publish(event: NotificationJobEvent): Promise<void>;
  healthCheck(): Promise<void>;
  close(): Promise<void>;
}
