import { CosmosClient } from '@azure/cosmos';

export class CosmosService {
  private _client: CosmosClient;
  private _database: any;

  constructor() {
    this._client = new CosmosClient({
      endpoint: process.env.COSMOS_ENDPOINT!,
      key: process.env.COSMOS_KEY!,
      connectionPolicy: {
        requestTimeout: 10000,
        retryOptions: {
          maxRetryAttemptCount: 3,
          maxWaitTimeInSeconds: 30,
        },
      },
    });

    this._database = this._client.database(process.env.COSMOS_DB ?? 'prox');
  }

  async healthCheck(): Promise<void> {
    await this._database.read();
  }
}
