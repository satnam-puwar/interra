import type { FastifyInstance } from 'fastify';
import { writeFileSync, mkdirSync } from 'node:fs';
import path from 'node:path';

export interface ExportOpenAPIOptions {
  /**
   * The Fastify instance with @fastify/swagger registered
   */
  app: FastifyInstance;

  /**
   * Output directory for the OpenAPI spec
   * @default 'openapi'
   */
  outputDir?: string;

  /**
   * Name of the output file (without extension)
   * @example 'identity-v1'
   */
  fileName: string;

  /**
   * Pretty print the JSON output
   * @default true
   */
  prettyPrint?: boolean;
}

/**
 * Export OpenAPI specification from a Fastify instance to a JSON file.
 *
 * @param options - Configuration options for export
 * @throws Error if the app doesn't have swagger plugin registered
 *
 * @example
 * ```typescript
 * import { buildIdentityApp } from './app';
 * import { exportOpenAPISpec } from '@intterra/http/openapi/export-spec';
 *
 * const app = await buildIdentityApp();
 * exportOpenAPISpec({
 *   app,
 *   fileName: 'identity-v1',
 * });
 * ```
 */
export function exportOpenAPISpec(options: ExportOpenAPIOptions): void {
  const { app, outputDir = 'openapi', fileName, prettyPrint = true } = options;

  // Ensure the app is ready
  if (!app.hasPlugin('@fastify/swagger')) {
    throw new Error('Fastify instance must have @fastify/swagger plugin registered');
  }

  // Get the OpenAPI spec from Fastify (swagger decorator is added by the plugin; cast to include it)
  const spec = (app as unknown as { swagger?: () => object }).swagger?.();

  if (!spec) {
    throw new Error('Failed to generate OpenAPI specification');
  }

  // Create output directory if it doesn't exist
  mkdirSync(outputDir, { recursive: true });

  // Build output file path
  const outputPath = path.join(outputDir, `${fileName}.json`);

  // Write the spec to file
  const jsonContent = prettyPrint ? JSON.stringify(spec, null, 2) : JSON.stringify(spec);

  writeFileSync(outputPath, jsonContent, 'utf-8');

  console.log(`✓ OpenAPI spec exported to ${outputPath}`);
}
