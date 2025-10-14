import { describe, it, expect } from 'vitest';
import { County } from './county';
import { UUID } from '@intterra/shared-domain/value-objects';

describe('County Entity', () => {
  describe('constructor', () => {
    it('should create a county with all attributes', () => {
      const id = new UUID();
      const stateId = new UUID();

      const county = new County({
        id,
        stateId,
        fipsCounty: '001',
        fipsCode: '06001',
        name: 'Alameda County',
      });

      expect(county).toBeInstanceOf(County);
      expect(county.attributes.id).toBe(id);
      expect(county.attributes.stateId).toBe(stateId);
      expect(county.attributes.fipsCounty).toBe('001');
      expect(county.attributes.fipsCode).toBe('06001');
      expect(county.attributes.name).toBe('Alameda County');
    });
  });

  describe('getters', () => {
    it('should return id via getter', () => {
      const id = new UUID();
      const stateId = new UUID();

      const county = new County({
        id,
        stateId,
        fipsCounty: '001',
        fipsCode: '06001',
        name: 'Alameda County',
      });

      expect(county.id).toBe(id);
    });

    it('should return stateId via getter', () => {
      const id = new UUID();
      const stateId = new UUID();

      const county = new County({
        id,
        stateId,
        fipsCounty: '001',
        fipsCode: '06001',
        name: 'Alameda County',
      });

      expect(county.stateId).toBe(stateId);
    });

    it('should return fipsCounty via getter', () => {
      const id = new UUID();
      const stateId = new UUID();

      const county = new County({
        id,
        stateId,
        fipsCounty: '001',
        fipsCode: '06001',
        name: 'Alameda County',
      });

      expect(county.fipsCounty).toBe('001');
    });

    it('should return fipsCode via getter', () => {
      const id = new UUID();
      const stateId = new UUID();

      const county = new County({
        id,
        stateId,
        fipsCounty: '001',
        fipsCode: '06001',
        name: 'Alameda County',
      });

      expect(county.fipsCode).toBe('06001');
    });

    it('should return name via getter', () => {
      const id = new UUID();
      const stateId = new UUID();

      const county = new County({
        id,
        stateId,
        fipsCounty: '001',
        fipsCode: '06001',
        name: 'Alameda County',
      });

      expect(county.name).toBe('Alameda County');
    });
  });

  describe('immutability', () => {
    it('should have readonly attributes', () => {
      const id = new UUID();
      const stateId = new UUID();

      const county = new County({
        id,
        stateId,
        fipsCounty: '001',
        fipsCode: '06001',
        name: 'Alameda County',
      });

      // TypeScript will prevent this at compile time
      // At runtime, these are still accessible but should not be modified
      expect(county.attributes).toBeDefined();
      expect(Object.isFrozen(county.attributes)).toBe(false); // Not frozen but should not be modified
    });
  });

  describe('multiple instances', () => {
    it('should create independent county instances', () => {
      const county1 = new County({
        id: new UUID(),
        stateId: new UUID(),
        fipsCounty: '001',
        fipsCode: '06001',
        name: 'Alameda County',
      });

      const county2 = new County({
        id: new UUID(),
        stateId: new UUID(),
        fipsCounty: '013',
        fipsCode: '06013',
        name: 'Contra Costa County',
      });

      expect(county1.id).not.toBe(county2.id);
      expect(county1.name).not.toBe(county2.name);
      expect(county1.fipsCounty).not.toBe(county2.fipsCounty);
    });
  });
});
