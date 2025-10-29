export interface FileProcessingStatus {
  id: string;
  tenantId: string;
  attachmentId?: string;
  uploadId: string;
  status: 'uploading' | 'processing' | 'completed' | 'failed';
  fileName: string;
  fileSize: number;
  contentType: string;
  errorMessage?: string;
  virusScanStatus?: 'clean' | 'infected' | 'scanning' | 'failed';
  processingStartedAt?: Date;
  processingCompletedAt?: Date;
  createdAt: Date;
}
