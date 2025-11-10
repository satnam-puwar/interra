export interface IDatabaseService {
  isHealthy(): Promise<boolean>;
  close(): Promise<void>;
}
