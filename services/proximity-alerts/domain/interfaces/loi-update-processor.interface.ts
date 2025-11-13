export interface ILoiUpdateProcessorService {
  processLoiUpdate(event: unknown): Promise<void>;
}
