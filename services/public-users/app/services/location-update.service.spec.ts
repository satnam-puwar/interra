import { describe, it, expect, vi, beforeEach } from 'vitest';
import { LocationUpdateService, type Principal } from './location-update.service';
import type { IEventPublisher } from '@domain/interfaces/location-event-publisher.interface';
import type { LocationEvent } from '@domain/interfaces/location-event-publisher.interface';
import { UUID } from '@intterra/shared-domain/value-objects';
import { ForbiddenError, BadValueError } from '@intterra/errors';

describe('LocationUpdateService', () => {
  let service: LocationUpdateService;
  let mockPublisher: IEventPublisher<LocationEvent>;

  beforeEach(() => {
    mockPublisher = {
      publish: vi.fn(),
      close: vi.fn(),
    };
    service = new LocationUpdateService(mockPublisher);
  });

  describe('processLocationUpdate', () => {
    const getValidRequest = (): {
      userId: string;
      lat: number;
      lon: number;
      timestamp: number;
    } => ({
      userId: '550e8400-e29b-41d4-a716-446655440000',
      lat: 45.5231,
      lon: -122.6765,
      timestamp: Date.now(),
    });

    const validPrincipal: Principal = {
      authenticated: true,
      userId: new UUID('550e8400-e29b-41d4-a716-446655440000'),
      tenantId: new UUID('00000000-0000-0000-0000-000000000000'),
    };

    describe('authorization', () => {
      it('should allow when userId matches principal', async () => {
        await service.processLocationUpdate(getValidRequest(), validPrincipal);

        expect(mockPublisher.publish).toHaveBeenCalledOnce();
      });

      it('should throw ForbiddenError when userId does not match principal', async () => {
        const differentPrincipal: Principal = {
          authenticated: true,
          userId: new UUID('450e8400-e29b-41d4-a716-446655440000'),
          tenantId: new UUID('00000000-0000-0000-0000-000000000000'),
        };

        await expect(
          service.processLocationUpdate(getValidRequest(), differentPrincipal),
        ).rejects.toThrow(ForbiddenError);

        expect(mockPublisher.publish).not.toHaveBeenCalled();
      });
    });

    describe('latitude validation', () => {
      it('should accept valid latitude at minimum boundary', async () => {
        const request = { ...getValidRequest(), lat: -90 };

        await service.processLocationUpdate(request, validPrincipal);

        expect(mockPublisher.publish).toHaveBeenCalledOnce();
      });

      it('should accept valid latitude at maximum boundary', async () => {
        const request = { ...getValidRequest(), lat: 90 };

        await service.processLocationUpdate(request, validPrincipal);

        expect(mockPublisher.publish).toHaveBeenCalledOnce();
      });

      it('should throw BadValueError for latitude below minimum', async () => {
        const request = { ...getValidRequest(), lat: -90.0001 };

        await expect(service.processLocationUpdate(request, validPrincipal)).rejects.toThrow(
          BadValueError,
        );
        await expect(service.processLocationUpdate(request, validPrincipal)).rejects.toThrow(
          'Latitude must be between -90 and 90',
        );

        expect(mockPublisher.publish).not.toHaveBeenCalled();
      });

      it('should throw BadValueError for latitude above maximum', async () => {
        const request = { ...getValidRequest(), lat: 90.0001 };

        await expect(service.processLocationUpdate(request, validPrincipal)).rejects.toThrow(
          BadValueError,
        );
        await expect(service.processLocationUpdate(request, validPrincipal)).rejects.toThrow(
          'Latitude must be between -90 and 90',
        );

        expect(mockPublisher.publish).not.toHaveBeenCalled();
      });
    });

    describe('longitude validation', () => {
      it('should accept valid longitude at minimum boundary', async () => {
        const request = { ...getValidRequest(), lon: -180 };

        await service.processLocationUpdate(request, validPrincipal);

        expect(mockPublisher.publish).toHaveBeenCalledOnce();
      });

      it('should accept valid longitude at maximum boundary', async () => {
        const request = { ...getValidRequest(), lon: 180 };

        await service.processLocationUpdate(request, validPrincipal);

        expect(mockPublisher.publish).toHaveBeenCalledOnce();
      });

      it('should throw BadValueError for longitude below minimum', async () => {
        const request = { ...getValidRequest(), lon: -180.0001 };

        await expect(service.processLocationUpdate(request, validPrincipal)).rejects.toThrow(
          BadValueError,
        );
        await expect(service.processLocationUpdate(request, validPrincipal)).rejects.toThrow(
          'Longitude must be between -180 and 180',
        );

        expect(mockPublisher.publish).not.toHaveBeenCalled();
      });

      it('should throw BadValueError for longitude above maximum', async () => {
        const request = { ...getValidRequest(), lon: 180.0001 };

        await expect(service.processLocationUpdate(request, validPrincipal)).rejects.toThrow(
          BadValueError,
        );
        await expect(service.processLocationUpdate(request, validPrincipal)).rejects.toThrow(
          'Longitude must be between -180 and 180',
        );

        expect(mockPublisher.publish).not.toHaveBeenCalled();
      });
    });

    describe('timestamp validation', () => {
      it('should generate server timestamp when not provided', async () => {
        // eslint-disable-next-line @typescript-eslint/no-unused-vars
        const { timestamp, ...requestWithoutTimestamp } = getValidRequest();
        const beforeCall = Date.now();

        await service.processLocationUpdate(requestWithoutTimestamp, validPrincipal);

        const afterCall = Date.now();
        const [[publishedEvent]] = (mockPublisher.publish as any).mock.calls;
        expect(publishedEvent.timestamp).toBeGreaterThanOrEqual(beforeCall);
        expect(publishedEvent.timestamp).toBeLessThanOrEqual(afterCall);
        expect(publishedEvent.metadata.timestampSource).toBe('server');
      });

      it('should use client timestamp when provided', async () => {
        const clientTimestamp = Date.now();
        const request = { ...getValidRequest(), timestamp: clientTimestamp };

        await service.processLocationUpdate(request, validPrincipal);

        const [[publishedEvent]] = (mockPublisher.publish as any).mock.calls;
        expect(publishedEvent.timestamp).toBe(clientTimestamp);
        expect(publishedEvent.metadata.timestampSource).toBe('client');
      });

      it('should throw BadValueError for timestamp too far in future', async () => {
        const request = { ...getValidRequest(), timestamp: Date.now() + 1000 * 60 * 10 }; // 10 minutes

        await expect(service.processLocationUpdate(request, validPrincipal)).rejects.toThrow(
          BadValueError,
        );
        await expect(service.processLocationUpdate(request, validPrincipal)).rejects.toThrow(
          'cannot be more than 5 minutes in the future',
        );

        expect(mockPublisher.publish).not.toHaveBeenCalled();
      });

      it('should throw BadValueError for timestamp too far in past', async () => {
        const request = { ...getValidRequest(), timestamp: Date.now() - 1000 * 60 * 60 * 25 }; // 25 hours

        await expect(service.processLocationUpdate(request, validPrincipal)).rejects.toThrow(
          BadValueError,
        );
        await expect(service.processLocationUpdate(request, validPrincipal)).rejects.toThrow(
          'Timestamp cannot be older than',
        );

        expect(mockPublisher.publish).not.toHaveBeenCalled();
      });

      it('should accept timestamp within 5 minutes future window', async () => {
        const request = { ...getValidRequest(), timestamp: Date.now() + 1000 * 60 * 4 }; // 4 minutes

        await service.processLocationUpdate(request, validPrincipal);

        expect(mockPublisher.publish).toHaveBeenCalledOnce();
      });

      it('should accept timestamp within 24 hours past window', async () => {
        const request = { ...getValidRequest(), timestamp: Date.now() - 1000 * 60 * 60 * 23 }; // 23 hours

        await service.processLocationUpdate(request, validPrincipal);

        expect(mockPublisher.publish).toHaveBeenCalledOnce();
      });
    });

    describe('metadata handling', () => {
      it('should preserve client metadata when provided', async () => {
        const metadata = {
          deviceId: 'device-123',
          accuracy: 10.5,
          source: 'gps',
        };
        const request = { ...getValidRequest(), metadata };

        await service.processLocationUpdate(request, validPrincipal);

        const [[publishedEvent]] = (mockPublisher.publish as any).mock.calls;
        expect(publishedEvent.metadata).toMatchObject(metadata);
        expect(publishedEvent.metadata.timestampSource).toBeDefined();
      });

      it('should add timestampSource to metadata', async () => {
        const request = { ...getValidRequest(), metadata: { deviceId: 'test' } };

        await service.processLocationUpdate(request, validPrincipal);

        const [[publishedEvent]] = (mockPublisher.publish as any).mock.calls;
        expect(publishedEvent.metadata.timestampSource).toBe('client');
        expect(publishedEvent.metadata.deviceId).toBe('test');
      });

      it('should create metadata with only timestampSource when not provided', async () => {
        // eslint-disable-next-line @typescript-eslint/no-unused-vars
        const { timestamp, ...requestWithoutTimestamp } = getValidRequest();

        await service.processLocationUpdate(requestWithoutTimestamp, validPrincipal);

        const [[publishedEvent]] = (mockPublisher.publish as any).mock.calls;
        expect(publishedEvent.metadata).toEqual({ timestampSource: 'server' });
      });

      it('should throw BadValueError for invalid metadata (array)', async () => {
        const request = { ...getValidRequest(), metadata: [] as any };

        await expect(service.processLocationUpdate(request, validPrincipal)).rejects.toThrow(
          BadValueError,
        );
        await expect(service.processLocationUpdate(request, validPrincipal)).rejects.toThrow(
          'Metadata must be an object',
        );

        expect(mockPublisher.publish).not.toHaveBeenCalled();
      });

      it('should throw BadValueError for invalid metadata (string)', async () => {
        const request = { ...getValidRequest(), metadata: 'invalid' as any };

        await expect(service.processLocationUpdate(request, validPrincipal)).rejects.toThrow(
          BadValueError,
        );
        await expect(service.processLocationUpdate(request, validPrincipal)).rejects.toThrow(
          'Metadata must be an object',
        );

        expect(mockPublisher.publish).not.toHaveBeenCalled();
      });
    });

    describe('event publishing', () => {
      it('should publish event with correct structure', async () => {
        const validRequest = getValidRequest();
        await service.processLocationUpdate(validRequest, validPrincipal);

        expect(mockPublisher.publish).toHaveBeenCalledOnce();
        const [[publishedEvent]] = (mockPublisher.publish as any).mock.calls;

        expect(publishedEvent).toMatchObject({
          userId: validRequest.userId,
          lat: validRequest.lat,
          lon: validRequest.lon,
          timestamp: validRequest.timestamp,
        });
        expect(publishedEvent.metadata).toBeDefined();
        expect(publishedEvent.metadata.timestampSource).toBeDefined();
      });

      it('should propagate publisher errors', async () => {
        const publishError = new Error('Event Hub connection failed');
        (mockPublisher.publish as any).mockRejectedValueOnce(publishError);

        await expect(
          service.processLocationUpdate(getValidRequest(), validPrincipal),
        ).rejects.toThrow(publishError);
      });

      it('should handle network timeout errors', async () => {
        const timeoutError = new Error('Request timeout');
        (mockPublisher.publish as any).mockRejectedValueOnce(timeoutError);

        await expect(
          service.processLocationUpdate(getValidRequest(), validPrincipal),
        ).rejects.toThrow(timeoutError);
      });
    });
  });
});
