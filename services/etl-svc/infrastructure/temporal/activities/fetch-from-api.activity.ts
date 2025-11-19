import * as activity from '@temporalio/activity';
import fetch, { type RequestInit } from 'node-fetch';
import { Match } from 'effect';

export interface FetchFromAPIConfig {
  url: string;
  method?: 'GET' | 'POST' | 'PUT' | 'DELETE';
  headers?: Record<string, string>;
  body?: unknown;
  auth?: {
    type: 'bearer' | 'basic' | 'apiKey';
    token?: string;
    username?: string;
    password?: string;
    apiKey?: string;
    apiKeyHeader?: string;
  };
}

export interface FetchResult {
  data: unknown;
  status: number;
  headers: Record<string, string>;
}

/**
 * Activity: Fetch data from external API
 */
export async function fetchFromAPI(config: FetchFromAPIConfig): Promise<FetchResult> {
  activity.log.info('Fetching data from API', { url: config.url, method: config.method });

  try {
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      ...config.headers,
    };

    // Add authentication headers
    if (config.auth) {
      Match.value(config.auth.type).pipe(
        Match.when('bearer', () => {
          if (config.auth!.token) {
            headers['Authorization'] = `Bearer ${config.auth!.token}`;
          }
        }),
        Match.when('basic', () => {
          if (config.auth!.username && config.auth!.password) {
            const credentials = Buffer.from(`${config.auth!.username}:${config.auth!.password}`).toString('base64');
            headers['Authorization'] = `Basic ${credentials}`;
          }
        }),
        Match.when('apiKey', () => {
          if (config.auth!.apiKey && config.auth!.apiKeyHeader) {
            headers[config.auth!.apiKeyHeader] = config.auth!.apiKey;
          }
        }),
        Match.exhaustive
      );
    }

    const requestOptions: RequestInit = {
      method: config.method ?? 'GET',
      headers,
    };

    if (config.body) {
      requestOptions.body = JSON.stringify(config.body);
    }

    const response = await fetch(config.url, requestOptions);

    const data = await response.json();
    const responseHeaders: Record<string, string> = {};
    response.headers.forEach((value, key) => {
      responseHeaders[key] = value;
    });

    activity.log.info('API fetch successful', {
      url: config.url,
      status: response.status,
    });

    return {
      data,
      status: response.status,
      headers: responseHeaders,
    };
  } catch (error) {
    activity.log.error('API fetch failed', { url: config.url, error });
    throw new Error(`Failed to fetch from API ${config.url}: ${error}`);
  }
}
