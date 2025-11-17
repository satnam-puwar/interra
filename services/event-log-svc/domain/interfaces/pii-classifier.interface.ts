import type { PIIClassificationRequest, PIIClassificationResult } from '@domain/entities/pii-classification.entity';

export interface IPIIClassifier {
  classifyEventData(request: PIIClassificationRequest, correlationId?: string): Promise<PIIClassificationResult>;
}
