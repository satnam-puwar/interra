import { describe, it, expect } from 'vitest';
import { Tenant } from './tenant';
import { UUID } from '@intterra/shared-domain/value-objects';

describe('Tenant Entity', () => {
  const creator = new UUID();

  it('creates a tenant with defaults and normalization', () => {
    const tenant = Tenant.create(
      {
        name: '  Acme Corp  ',
        contactEmail: 'ADMIN@ACME.COM',
        contactNumber: '  +1-555-1234  ',
        address: '  123 Main St  ',
        externalAuthId: new UUID().attributes.value,
      },
      creator,
      creator,
    );

    expect(tenant).toBeInstanceOf(Tenant);
    // normalized values
    expect(tenant.attributes.name).toBe('Acme Corp');
    expect(tenant.attributes.contactEmail).toBe('admin@acme.com');
    expect(tenant.attributes.contactNumber).toBe('+1-555-1234');
    expect(tenant.attributes.address).toBe('123 Main St');

    // defaults
    expect(tenant.attributes.isActive).toBe(true);
    expect(tenant.attributes.isPublic).toBe(false);
    expect(typeof tenant.attributes.externalAuthId).toBe('string');

    // metadata
    expect(tenant.createdBy.attributes.value).toBe(creator.attributes.value);
    expect(tenant.updatedBy.attributes.value).toBe(creator.attributes.value);
    expect(tenant.createdAt).toBeInstanceOf(Date);
    expect(tenant.updatedAt).toBeInstanceOf(Date);
  });

  it('allows null contactNumber and address', () => {
    const tenant = Tenant.create(
      {
        name: 'Acme',
        contactEmail: 'a@b.com',
        contactNumber: null,
        address: null,
        externalAuthId: new UUID().attributes.value,
      },
      creator,
      creator,
    );

    expect(tenant.attributes.contactNumber).toBeNull();
    expect(tenant.attributes.address).toBeNull();
  });

  it('throws on invalid contact email', () => {
    expect(() =>
      Tenant.create(
        {
          name: 'Acme',
          contactEmail: 'invalid-email',
          externalAuthId: new UUID().attributes.value,
        },
        creator,
        creator,
      ),
    ).toThrowError('Invalid contact email format');
  });

  it('throws on empty name after trimming', () => {
    expect(() =>
      Tenant.create(
        {
          name: '   ',
          contactEmail: 'a@b.com',
          externalAuthId: new UUID().attributes.value,
        },
        creator,
        creator,
      ),
    ).toThrowError('Tenant name cannot be empty');
  });

  it('deactivate and activate update status and metadata', () => {
    const actor = new UUID();
    const tenant = Tenant.create(
      { name: 'Acme', contactEmail: 'a@b.com', externalAuthId: new UUID().attributes.value },
      creator,
      creator,
    );

    const prevUpdatedAt = tenant.updatedAt;
    tenant.deactivate(actor);
    expect(tenant.attributes.isActive).toBe(false);
    expect(tenant.updatedBy.attributes.value).toBe(actor.attributes.value);
    expect(tenant.updatedAt.getTime()).toBeGreaterThanOrEqual(prevUpdatedAt.getTime());

    const updatedAt2 = tenant.updatedAt;
    tenant.activate(actor);
    expect(tenant.attributes.isActive).toBe(true);
    expect(tenant.updatedBy.attributes.value).toBe(actor.attributes.value);
    expect(tenant.updatedAt.getTime()).toBeGreaterThanOrEqual(updatedAt2.getTime());
  });

  it('renameTenant updates name and metadata', () => {
    const actor = new UUID();
    const tenant = Tenant.create(
      { name: 'Old', contactEmail: 'a@b.com', externalAuthId: new UUID().attributes.value },
      creator,
      creator,
    );
    const prevUpdatedAt = tenant.updatedAt;
    tenant.renameTenant('New Name', actor);
    expect(tenant.attributes.name).toBe('New Name');
    expect(tenant.updatedBy.attributes.value).toBe(actor.attributes.value);
    expect(tenant.updatedAt.getTime()).toBeGreaterThanOrEqual(prevUpdatedAt.getTime());
  });

  it('updateContactDetails updates values and metadata', () => {
    const actor = new UUID();
    const tenant = Tenant.create(
      { name: 'Acme', contactEmail: 'a@b.com', externalAuthId: new UUID().attributes.value },
      creator,
      creator,
    );
    const prevUpdatedAt = tenant.updatedAt;

    tenant.updateContactDetails('X@Y.COM', null, '  500 Broad St  ', actor);
    expect(tenant.attributes.contactEmail).toBe('X@Y.COM');
    expect(tenant.attributes.contactNumber).toBeNull();
    expect(tenant.attributes.address).toBe('  500 Broad St  ');
    expect(tenant.updatedBy.attributes.value).toBe(actor.attributes.value);
    expect(tenant.updatedAt.getTime()).toBeGreaterThanOrEqual(prevUpdatedAt.getTime());
  });

  it('setPublicStatus updates isPublic and metadata', () => {
    const actor = new UUID();
    const tenant = Tenant.create(
      { name: 'Acme', contactEmail: 'a@b.com', externalAuthId: new UUID().attributes.value },
      creator,
      creator,
    );
    const prevUpdatedAt = tenant.updatedAt;
    tenant.setPublicStatus(true, actor);
    expect(tenant.attributes.isPublic).toBe(true);
    expect(tenant.updatedBy.attributes.value).toBe(actor.attributes.value);
    expect(tenant.updatedAt.getTime()).toBeGreaterThanOrEqual(prevUpdatedAt.getTime());
  });
});
