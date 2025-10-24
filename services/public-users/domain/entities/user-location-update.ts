import { BadValueError } from '@intterra/errors';
import type { UUID } from '@intterra/shared-domain/value-objects';

/**
 * Timestamp validation constants
 * These prevent abuse while allowing reasonable clock skew and offline sync
 * Can be overridden via environment variables:
 * - LOCATION_TIMESTAMP_MAX_FUTURE_MS (default: 300000 = 5 minutes)
 * - LOCATION_TIMESTAMP_MAX_PAST_MS (default: 86400000 = 24 hours)
 */
const parsedFuture = Number(process.env.LOCATION_TIMESTAMP_MAX_FUTURE_MS);
const MAX_FUTURE_OFFSET_MS = Number.isFinite(parsedFuture) ? parsedFuture : 5 * 60 * 1000; // 5 minutes
const parsedPast = Number(process.env.LOCATION_TIMESTAMP_MAX_PAST_MS);
const MAX_PAST_OFFSET_MS = Number.isFinite(parsedPast) ? parsedPast : 24 * 60 * 60 * 1000; // 24 hours

/**
 * Represents a real-time user location update event.
 * This is a lightweight value object for validation - NOT persisted to database.
 * Events are published to Event Hub for processing by AF2 (proximity alerts).
 */
export interface UserLocationUpdateAttributes {
  userId: UUID;
  lat: number;
  lon: number;
  timestamp?: number; // Unix milliseconds - optional, validated if provided
  metadata?: Record<string, unknown>;
}

export class UserLocationUpdate {
  private constructor(
    public readonly attributes: Readonly<UserLocationUpdateAttributes>,
    private readonly serverTimestamp?: number,
  ) {}

  /**
   * Create and validate a user location update event
   *
   * @param attributes - Location update attributes
   * @returns Validated UserLocationUpdate instance
   * @throws {BadValueError} If validation fails
   */
  static create(attributes: UserLocationUpdateAttributes): UserLocationUpdate {
    // Note: userId validation is handled by UUID class constructor
    // If userId is passed, it's already validated as a valid UUID

    // Validate latitude
    if (!Number.isFinite(attributes.lat)) {
      throw new BadValueError('Latitude must be a valid number');
    }
    if (attributes.lat < -90 || attributes.lat > 90) {
      throw new BadValueError('Latitude must be between -90 and 90');
    }

    // Validate longitude
    if (!Number.isFinite(attributes.lon)) {
      throw new BadValueError('Longitude must be a valid number');
    }
    if (attributes.lon < -180 || attributes.lon > 180) {
      throw new BadValueError('Longitude must be between -180 and 180');
    }

    // Validate timestamp if provided - reject null explicitly
    if (attributes.timestamp === null) {
      throw new BadValueError('Timestamp must be a positive number');
    }
    if (attributes.timestamp !== undefined) {
      UserLocationUpdate.validateTimestamp(attributes.timestamp);
    }

    // Validate metadata if provided
    if (attributes.metadata !== undefined && attributes.metadata !== null) {
      if (typeof attributes.metadata !== 'object' || Array.isArray(attributes.metadata)) {
        throw new BadValueError('Metadata must be an object');
      }
    }

    // Freeze attributes to prevent mutation and capture server timestamp once if needed
    const frozenAttributes = Object.freeze({
      ...attributes,
      metadata:
        attributes.metadata != null
          ? Object.freeze({ ...(attributes.metadata as Record<string, unknown>) })
          : undefined,
    }) as Readonly<UserLocationUpdateAttributes>;

    const serverTimestamp = attributes.timestamp === undefined ? Date.now() : undefined;

    return new UserLocationUpdate(frozenAttributes, serverTimestamp);
  }

  /**
   * Validate timestamp is within acceptable range
   * Prevents fake future locations and very old stale locations
   *
   * @param timestamp - Unix milliseconds
   * @throws {BadValueError} If timestamp is invalid
   */
  private static validateTimestamp(timestamp: number): void {
    if (!Number.isFinite(timestamp) || timestamp <= 0) {
      throw new BadValueError('Timestamp must be a positive number');
    }

    const now = Date.now();
    const diff = timestamp - now;

    // Check if timestamp is too far in the future
    if (diff > MAX_FUTURE_OFFSET_MS) {
      throw new BadValueError(
        `Timestamp cannot be more than ${MAX_FUTURE_OFFSET_MS / 1000 / 60} minutes in the future`,
      );
    }

    // Check if timestamp is too old
    if (diff < -MAX_PAST_OFFSET_MS) {
      throw new BadValueError(
        `Timestamp cannot be older than ${MAX_PAST_OFFSET_MS / 1000 / 60 / 60} hours`,
      );
    }
  }

  /**
   * Get the timestamp to use for this event
   * Uses client timestamp if provided, otherwise uses captured server timestamp
   *
   * @returns Unix milliseconds timestamp
   */
  getTimestamp(): number {
    return this.attributes.timestamp ?? this.serverTimestamp!;
  }

  /**
   * Determine whether timestamp is client-provided or server-generated
   *
   * @returns 'client' or 'server'
   */
  getTimestampSource(): 'client' | 'server' {
    return this.attributes.timestamp !== undefined ? 'client' : 'server';
  }
}
