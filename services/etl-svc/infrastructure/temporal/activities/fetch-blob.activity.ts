import * as activity from '@temporalio/activity';
import fetch from 'node-fetch';

export interface FetchBlobConfig {
  url: string;
  headers?: Record<string, string>;
  auth?: {
    type: 'bearer' | 'basic' | 'apiKey';
    token?: string;
    username?: string;
    password?: string;
    apiKey?: string;
    apiKeyHeader?: string;
  };
}

export interface BlobResult {
  buffer: Buffer;
  contentType: string;
  size: number;
  url: string;
}

/**
 * Activity: Fetch blob/binary data from URL
 */
export async function fetchBlob(config: FetchBlobConfig): Promise<BlobResult> {
  activity.log.info('Fetching blob from URL', { url: config.url });

  try {
    const headers: Record<string, string> = {
      ...config.headers,
    };

    // Add authentication headers
    if (config.auth) {
      switch (config.auth.type) {
        case 'bearer':
          if (config.auth.token) {
            headers['Authorization'] = `Bearer ${config.auth.token}`;
          }
          break;
        case 'basic':
          if (config.auth.username && config.auth.password) {
            const credentials = Buffer.from(`${config.auth.username}:${config.auth.password}`).toString('base64');
            headers['Authorization'] = `Basic ${credentials}`;
          }
          break;
        case 'apiKey':
          if (config.auth.apiKey && config.auth.apiKeyHeader) {
            headers[config.auth.apiKeyHeader] = config.auth.apiKey;
          }
          break;
      }
    }

    const response = await fetch(config.url, {
      method: 'GET',
      headers,
    });

    if (!response.ok) {
      throw new Error(`HTTP ${response.status}: ${response.statusText}`);
    }

    const arrayBuffer = await response.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);
    const contentType = response.headers.get('content-type') || 'application/octet-stream';

    activity.log.info('Blob fetched successfully', {
      url: config.url,
      size: buffer.length,
      contentType,
    });

    return {
      buffer,
      contentType,
      size: buffer.length,
      url: config.url,
    };
  } catch (error) {
    activity.log.error('Blob fetch failed', { url: config.url, error });
    throw new Error(`Failed to fetch blob from ${config.url}: ${error}`);
  }
}
