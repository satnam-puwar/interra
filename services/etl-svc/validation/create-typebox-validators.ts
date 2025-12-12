import { FormatRegistry } from '@sinclair/typebox';

/**
 * Register custom TypeBox format validators.
 * This should be called once during application startup.
 *
 * Registers:
 * - uuid: Validates UUID v4 format
 * - date-time: Validates ISO 8601 date-time format
 * - uri: Validates URI format (http/https URLs)
 */
export function createTypeBoxValidators(): void {
  // UUID format validator
  FormatRegistry.Set('uuid', (value: string) => {
    const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
    return uuidRegex.test(value);
  });

  // ISO 8601 date-time format validator
  FormatRegistry.Set('date-time', (value: string) => {
    // Accept formats like: 2025-09-29T10:15:30Z, 2025-09-29T10:15:30.000Z, 2025-09-29T10:15:30+00:00
    const iso8601Regex = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{3})?([+-]\d{2}:\d{2}|Z)$/;
    if (!iso8601Regex.test(value)) {
      return false;
    }

    // Additionally check if it's a valid date
    const date = new Date(value);
    return !isNaN(date.getTime());
  });

  // URI format validator (http/https URLs)
  FormatRegistry.Set('uri', (value: string) => {
    try {
      const url = new URL(value);
      return url.protocol === 'http:' || url.protocol === 'https:';
    } catch {
      return false;
    }
  });
}
