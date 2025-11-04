import { BadValueError, ForbiddenError } from '@intterra/errors';
import type { IEventPublisher, LocationEvent } from '@domain/interfaces';
import type { UUID } from '@intterra/shared-domain/value-objects';

/**
 * Request for location update
 */
export interface LocationUpdateRequest {
  userId: string; // UUID string
  lat: number;
  lon: number;
  timestamp?: number;
  metadata?: Record<string, unknown>;
}

/**
 * Principal information from authentication
 */
export interface Principal {
  userId: UUID;
  tenantId: UUID;
  authenticated: boolean;
}

/**
 * Timestamp validation constants
 * Can be overridden via environment variables:
 * - LOCATION_TIMESTAMP_MAX_FUTURE_MS (default: 300000 = 5 minutes)
 * - LOCATION_TIMESTAMP_MAX_PAST_MS (default: 86400000 = 24 hours)
 */
const parsedFuture = Number(process.env.LOCATION_TIMESTAMP_MAX_FUTURE_MS);
const MAX_FUTURE_OFFSET_MS = Number.isFinite(parsedFuture) ? parsedFuture : 5 * 60 * 1000;
const parsedPast = Number(process.env.LOCATION_TIMESTAMP_MAX_PAST_MS);
const MAX_PAST_OFFSET_MS = Number.isFinite(parsedPast) ? parsedPast : 24 * 60 * 60 * 1000;

/**
 * Service for handling location update business logic
 * Responsible for authorization, validation, and event publishing
 */
export class LocationUpdateService {
  constructor(private readonly eventPublisher: IEventPublisher<LocationEvent>) {}

  /**
   * Process a location update request
   *
   * @param request - Location update data
   * @param principal - Authenticated user information
   * @throws {ForbiddenError} If user attempts to submit location for another user
   * @throws {BadValueError} If validation fails
   */
  async processLocationUpdate(request: LocationUpdateRequest, principal: Principal): Promise<void> {
    // Authorization: User can ONLY submit their own location
    if (principal.userId.attributes.value !== request.userId) {
      throw new ForbiddenError('Users can only submit their own location');
    }

    // Validate all inputs and determine timestamp
    const { timestamp: finalTimestamp, timestampSource } =
      LocationUpdateService.validateAndPrepareRequest(request);

    // Build event for publishing
    const event: LocationEvent = {
      userId: request.userId,
      lat: request.lat,
      lon: request.lon,
      timestamp: finalTimestamp,
      metadata: {
        ...request.metadata,
        timestampSource,
      },
    };

    // Publish to event hub (errors will bubble up to route handler)
    await this.eventPublisher.publish(event);
  }

  /**
   * Validate all request fields and prepare final values
   *
   * @param request - Location update request to validate
   * @returns Validated timestamp and its source
   * @throws {BadValueError} If any validation fails
   */
  private static validateAndPrepareRequest(request: LocationUpdateRequest): {
    timestamp: number;
    timestampSource: 'client' | 'server';
  } {
    // Validate coordinates
    LocationUpdateService.validateLatitude(request.lat);
    LocationUpdateService.validateLongitude(request.lon);

    // Validate and determine timestamp
    let finalTimestamp: number;
    let timestampSource: 'client' | 'server';

    if (request.timestamp === null) {
      throw new BadValueError('Timestamp must be a positive number');
    }

    if (request.timestamp !== undefined) {
      LocationUpdateService.validateTimestamp(request.timestamp);
      finalTimestamp = request.timestamp;
      timestampSource = 'client';
    } else {
      finalTimestamp = Date.now();
      timestampSource = 'server';
    }

    // Validate metadata if provided
    if (request.metadata !== undefined && request.metadata !== null) {
      LocationUpdateService.validateMetadata(request.metadata);
    }

    return { timestamp: finalTimestamp, timestampSource };
  }

  /**
   * Validate latitude is within valid range
   */
  private static validateLatitude(lat: number): void {
    if (!Number.isFinite(lat)) {
      throw new BadValueError('Latitude must be a valid number');
    }
    if (lat < -90 || lat > 90) {
      throw new BadValueError('Latitude must be between -90 and 90');
    }
  }

  /**
   * Validate longitude is within valid range
   */
  private static validateLongitude(lon: number): void {
    if (!Number.isFinite(lon)) {
      throw new BadValueError('Longitude must be a valid number');
    }
    if (lon < -180 || lon > 180) {
      throw new BadValueError('Longitude must be between -180 and 180');
    }
  }

  /**
   * Validate timestamp is within acceptable range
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
   * Validate metadata is a proper object (not array or primitive)
   */
  private static validateMetadata(metadata: unknown): void {
    if (typeof metadata !== 'object' || Array.isArray(metadata)) {
      throw new BadValueError('Metadata must be an object');
    }
  }
}
