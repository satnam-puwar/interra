import { describe, it, expect, vi } from 'vitest';
import { IncidentRGIReindexService } from './incident-rgi-reindex.service';
import type {
  IIncidentRepository,
  ILocationOfInterestRepository,
  IReverseGeofenceIndexRepository,
} from '@domain/repositories';
import { NotFoundError } from '@intterra/errors';
import { UUID } from '@intterra/shared-domain/value-objects';

function makeUUID(value: string): UUID {
  return new UUID(value);
}

describe('IncidentRGIReindexService', () => {
  it('throws NotFoundError when incident does not exist', async () => {
    const incidentId = makeUUID('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa');

    const incidentRepository: IIncidentRepository = {
      getById: vi.fn().mockResolvedValue(null),
    } as unknown as IIncidentRepository;

    const loiRepository: ILocationOfInterestRepository = {
      findEnabledWithinDistanceOfPoint: vi.fn(),
    } as unknown as ILocationOfInterestRepository;

    const rgiRepository: IReverseGeofenceIndexRepository = {
      replaceForIncident: vi.fn(),
    } as unknown as IReverseGeofenceIndexRepository;

    const svc = new IncidentRGIReindexService(incidentRepository, loiRepository, rgiRepository);

    await expect(svc.rebuildRGIForIncident(incidentId)).rejects.toBeInstanceOf(NotFoundError);
    expect(incidentRepository.getById).toHaveBeenCalledOnce();
  });

  it('filters LOIs by effective radius and replaces RGI entries with rounded distance', async () => {
    const incidentId = makeUUID('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb');
    const tenantId = makeUUID('cccccccc-cccc-4ccc-8ccc-cccccccccccc');

    const incident = {
      incidentId,
      tenantId,
      name: 'Test',
      description: undefined,
      location: 'POINT(-122.4194 37.7749)',
      radiusMeters: 500,
      status: 'active' as const,
      incidentCreationTimestamp: new Date('2024-01-01T00:00:00.000Z'),
      endedAt: undefined,
      metadata: undefined,
      createdAt: new Date('2024-01-01T00:00:00.000Z'),
      updatedAt: new Date('2024-01-01T00:05:00.000Z'),
    };

    const incidentRepository: IIncidentRepository = {
      getById: vi.fn().mockResolvedValue(incident),
    } as unknown as IIncidentRepository;

    const loiRepository: ILocationOfInterestRepository = {
      findEnabledWithinDistanceOfPoint: vi.fn().mockResolvedValue([
        // inside effective radius -> included
        {
          loiId: makeUUID('11111111-1111-4111-8111-111111111111'),
          userId: makeUUID('22222222-2222-4222-8222-222222222222'),
          distanceMeters: 123.7,
          radiusMeters: 150,
        },
        // outside effective radius -> filtered out
        {
          loiId: makeUUID('33333333-3333-4333-8333-333333333333'),
          userId: makeUUID('44444444-4444-4444-8444-444444444444'),
          distanceMeters: 201,
          radiusMeters: 200,
        },
      ]),
    } as unknown as ILocationOfInterestRepository;

    const replaceForIncident = vi.fn().mockResolvedValue(undefined);
    const rgiRepository: IReverseGeofenceIndexRepository = {
      replaceForIncident,
    } as unknown as IReverseGeofenceIndexRepository;

    const svc = new IncidentRGIReindexService(incidentRepository, loiRepository, rgiRepository);
    await svc.rebuildRGIForIncident(incidentId);

    expect(loiRepository.findEnabledWithinDistanceOfPoint).toHaveBeenCalledOnce();
    expect(replaceForIncident).toHaveBeenCalledOnce();

    const [[passedIncidentId, entriesArg]] = replaceForIncident.mock.calls;
    expect(passedIncidentId).toEqual(incidentId);
    expect(entriesArg).toEqual([
      {
        loiId: makeUUID('11111111-1111-4111-8111-111111111111'),
        userId: makeUUID('22222222-2222-4222-8222-222222222222'),
        distanceMeters: 124, // rounded
        incidentCreationTimestamp: incident.incidentCreationTimestamp,
      },
    ]);
  });

  it('falls back to createdAt when incidentCreationTimestamp is undefined', async () => {
    const incidentId = makeUUID('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb');

    const incident = {
      incidentId,
      tenantId: makeUUID('cccccccc-cccc-4ccc-8ccc-cccccccccccc'),
      name: 'Test',
      description: undefined,
      location: 'POINT(-122.4194 37.7749)',
      radiusMeters: 300,
      status: 'active' as const,
      incidentCreationTimestamp: undefined,
      endedAt: undefined,
      metadata: undefined,
      createdAt: new Date('2024-03-01T00:00:00.000Z'),
      updatedAt: new Date('2024-03-01T00:05:00.000Z'),
    };

    const incidentRepository: IIncidentRepository = {
      getById: vi.fn().mockResolvedValue(incident),
    } as unknown as IIncidentRepository;

    const loiRepository: ILocationOfInterestRepository = {
      findEnabledWithinDistanceOfPoint: vi.fn().mockResolvedValue([
        {
          loiId: makeUUID('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'),
          userId: makeUUID('dddddddd-dddd-4ddd-8ddd-dddddddddddd'),
          distanceMeters: 100,
          radiusMeters: 150,
        },
      ]),
    } as unknown as ILocationOfInterestRepository;

    const replaceForIncident = vi.fn().mockResolvedValue(undefined);
    const rgiRepository: IReverseGeofenceIndexRepository = {
      replaceForIncident,
    } as unknown as IReverseGeofenceIndexRepository;

    const svc = new IncidentRGIReindexService(incidentRepository, loiRepository, rgiRepository);
    await svc.rebuildRGIForIncident(incidentId);

    const [[, entries]] = replaceForIncident.mock.calls as [
      [
        unknown,
        Array<{
          incidentCreationTimestamp: Date;
        }>,
      ],
    ];
    expect(entries[0].incidentCreationTimestamp).toEqual(incident.createdAt);
  });
});
