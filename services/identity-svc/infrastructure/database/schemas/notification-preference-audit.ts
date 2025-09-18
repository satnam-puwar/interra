export interface NotificationPreferenceAudit {
  id: string;
  userId: string;
  scope: 'GLOBAL' | 'CATEGORY';
  categoryId?: string | null;
  changedAt: Date;
  changedBy: string;
  oldValues?: Record<string, unknown>;
  newValues?: Record<string, unknown>;
}
