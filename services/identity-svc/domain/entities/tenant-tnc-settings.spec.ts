import { describe, it, expect, beforeAll, afterAll, beforeEach, vi } from 'vitest';
import { TenantTncSettings } from './tenant-tnc-settings';
import { UUID } from '@intterra/shared-domain/value-objects';

// Deterministic time via Vitest fake timers.
describe('TenantTncSettings Entity', () => {
  beforeAll(() => {
    vi.useFakeTimers();
  });

  afterAll(() => {
    vi.useRealTimers();
  });

  beforeEach(() => {
    vi.setSystemTime(new Date('2024-08-06T12:00:00.000Z'));
  });

  describe('create()', () => {
    it('should create with provided attributes and metadata', () => {
      const tenantId = 'tenant-123';
      const createdBy = new UUID();
      const updatedBy = new UUID();

      const settings = TenantTncSettings.create(
        { tenantId, isEnabled: false },
        createdBy,
        updatedBy,
      );

      expect(settings).toBeInstanceOf(TenantTncSettings);
      expect(settings.tenantId).toBe(tenantId);
      expect(settings.isEnabled).toBe(false);
      expect(settings.lastUpdatedBy).toBeNull();
      expect(settings.createdBy).toEqual(createdBy);
      expect(settings.updatedBy).toEqual(updatedBy);
      // updatedAt should equal mocked date
      expect(settings.updatedAt.toISOString()).toBe('2024-08-06T12:00:00.000Z');
    });

    it('should set lastUpdatedBy when provided', () => {
      const tenantId = 'tenant-123';
      const actor = new UUID();
      const settings = TenantTncSettings.create(
        { tenantId, isEnabled: true, lastUpdatedBy: actor },
        actor,
        actor,
      );

      expect(settings.lastUpdatedBy).toEqual(actor);
    });
  });

  describe('enable()', () => {
    it('should enable and update audit fields', () => {
      const tenantId = 'tenant-123';
      const createdBy = new UUID();
      const initialUpdater = new UUID();
      const laterActor = new UUID();

      const settings = TenantTncSettings.create(
        { tenantId, isEnabled: false },
        createdBy,
        initialUpdater,
      );

      // Advance mock time
      vi.setSystemTime(new Date('2024-08-06T13:00:00.000Z'));
      settings.enable(laterActor);

      expect(settings.isEnabled).toBe(true);
      expect(settings.lastUpdatedBy).toEqual(laterActor);
      expect(settings.updatedBy).toEqual(laterActor);
      expect(settings.updatedAt.toISOString()).toBe('2024-08-06T13:00:00.000Z');
    });
  });

  describe('disable()', () => {
    it('should disable and update audit fields', () => {
      const tenantId = 'tenant-123';
      const createdBy = new UUID();
      const initialUpdater = new UUID();
      const laterActor = new UUID();

      const settings = TenantTncSettings.create(
        { tenantId, isEnabled: true },
        createdBy,
        initialUpdater,
      );

      // Advance mock time
      vi.setSystemTime(new Date('2024-08-06T14:00:00.000Z'));
      settings.disable(laterActor);

      expect(settings.isEnabled).toBe(false);
      expect(settings.lastUpdatedBy).toEqual(laterActor);
      expect(settings.updatedBy).toEqual(laterActor);
      expect(settings.updatedAt.toISOString()).toBe('2024-08-06T14:00:00.000Z');
    });
  });
});
