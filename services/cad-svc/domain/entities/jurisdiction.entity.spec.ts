import { describe, it, expect } from 'vitest';
import { Jurisdiction } from './jurisdiction.entity';
import { UUID } from '@intterra/shared-domain/value-objects';
import { BadValueError } from '@intterra/errors';

describe('Jurisdiction entity', () => {
  it('creates successfully with minimal required fields and defaults nullables', () => {
    const tenantId = new UUID();
    const jurisdictionType = new UUID();
    const geometryStyle = new UUID();
    const actor = new UUID();

    const j = Jurisdiction.create(
      {
        tenantId,
        value: 'J-001',
        version: 1,
        status: true,
        jurisdictionType,
        geometryStyle,
        // omit optional description, geom, parentId to hit default branches
      },
      {
        createdBy: actor,
        updatedBy: actor,
      },
    );

    expect(j).toBeInstanceOf(Jurisdiction);
    expect(j.attributes.tenantId.attributes.value).toBe(tenantId.attributes.value);
    expect(j.attributes.value).toBe('J-001');
    expect(j.attributes.version).toBe(1);
    expect(j.attributes.status).toBe(true);
    expect(j.attributes.jurisdictionType.attributes.value).toBe(jurisdictionType.attributes.value);
    expect(j.attributes.geometryStyle.attributes.value).toBe(geometryStyle.attributes.value);
    // defaulted nullables
    expect(j.attributes.description).toBeNull();
    expect(j.attributes.geom).toBeNull();
    expect(j.attributes.parentId).toBeNull();
    // metadata
    expect(j.createdBy.attributes.value).toBe(actor.attributes.value);
    expect(j.updatedBy.attributes.value).toBe(actor.attributes.value);
  });

  it('sets provided optional fields (description, geom, parentId) and status=false', () => {
    const tenantId = new UUID();
    const parent = new UUID();
    const jurisdictionType = new UUID();
    const geometryStyle = new UUID();
    const actor = new UUID();

    const geomObj = { type: 'Polygon', coordinates: [] };

    const j = Jurisdiction.create(
      {
        tenantId,
        value: 'J-XYZ',
        description: 'A test jurisdiction',
        version: 2,
        status: false,
        jurisdictionType,
        geometryStyle,
        geom: geomObj,
        parentId: parent,
      },
      { createdBy: actor, updatedBy: actor },
    );

    expect(j.attributes.description).toBe('A test jurisdiction');
    expect(j.attributes.geom).toEqual(geomObj);
    expect(j.attributes.parentId?.attributes.value).toBe(parent.attributes.value);
    expect(j.attributes.status).toBe(false);
  });

  it('throws BadValueError when value is missing or empty/whitespace', () => {
    const tenantId = new UUID();
    const jurisdictionType = new UUID();
    const geometryStyle = new UUID();
    const actor = new UUID();

    // Empty string
    expect(() =>
      Jurisdiction.create(
        { tenantId, value: '', version: 1, status: true, jurisdictionType, geometryStyle },
        { createdBy: actor, updatedBy: actor },
      ),
    ).toThrow(BadValueError);

    // Whitespace-only
    expect(() =>
      Jurisdiction.create(
        { tenantId, value: '   ', version: 1, status: true, jurisdictionType, geometryStyle },
        { createdBy: actor, updatedBy: actor },
      ),
    ).toThrow(BadValueError);
  });

  it('throws BadValueError when version is not positive', () => {
    const tenantId = new UUID();
    const jurisdictionType = new UUID();
    const geometryStyle = new UUID();
    const actor = new UUID();

    // Zero version
    expect(() =>
      Jurisdiction.create(
        { tenantId, value: 'J', version: 0, status: true, jurisdictionType, geometryStyle },
        { createdBy: actor, updatedBy: actor },
      ),
    ).toThrow(BadValueError);

    // Negative version
    expect(() =>
      Jurisdiction.create(
        { tenantId, value: 'J', version: -1, status: true, jurisdictionType, geometryStyle },
        { createdBy: actor, updatedBy: actor },
      ),
    ).toThrow(BadValueError);
  });

  it('preserves provided value text (no trimming beyond validation)', () => {
    const tenantId = new UUID();
    const jurisdictionType = new UUID();
    const geometryStyle = new UUID();
    const actor = new UUID();

    const j = Jurisdiction.create(
      { tenantId, value: '  J-Name  ', version: 1, status: true, jurisdictionType, geometryStyle },
      { createdBy: actor, updatedBy: actor },
    );

    // Implementation only validates emptiness; it does not trim assignment
    expect(j.attributes.value).toBe('  J-Name  ');
  });
});
