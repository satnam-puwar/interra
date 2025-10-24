import { describe, it, expect } from 'vitest';
import { Group } from './group';
import { UUID } from '@intterra/shared-domain/value-objects';

describe('Group Entity', () => {
  const creator = new UUID();

  it('creates a group with defaults and normalization', () => {
    const tenantId = new UUID();
    const g = Group.create(
      {
        name: '  Operations  ',
        description: 'Ops group',
        tenantId,
      },
      creator,
      creator,
    );

    expect(g).toBeInstanceOf(Group);
    expect(g.attributes.name).toBe('Operations');
    expect(g.attributes.description).toBe('Ops group');
    expect(g.attributes.tenantId).toEqual(tenantId);
    expect(g.attributes.isActive).toBe(true);
    expect(g.attributes.roleIds).toEqual([]);

    // metadata
    expect(g.createdBy.attributes.value).toBe(creator.attributes.value);
    expect(g.updatedBy.attributes.value).toBe(creator.attributes.value);
    expect(g.createdAt).toBeInstanceOf(Date);
    expect(g.updatedAt).toBeInstanceOf(Date);
  });

  it('throws on empty name after trimming', () => {
    const tenantId = new UUID();
    expect(() => Group.create({ name: '   ', tenantId } as any, creator, creator)).toThrowError(
      'Group name cannot be empty',
    );
  });

  it('deactivate and activate update status and metadata', () => {
    const tenantId = new UUID();
    const actor = new UUID();
    const g = Group.create({ name: 'Alpha', tenantId }, creator, creator);
    const prevUpdatedAt = g.updatedAt;

    g.deactivate(actor);
    expect(g.attributes.isActive).toBe(false);
    expect(g.updatedBy.attributes.value).toBe(actor.attributes.value);
    expect(g.updatedAt.getTime()).toBeGreaterThanOrEqual(prevUpdatedAt.getTime());

    const updatedAt2 = g.updatedAt;
    g.activate(actor);
    expect(g.attributes.isActive).toBe(true);
    expect(g.updatedBy.attributes.value).toBe(actor.attributes.value);
    expect(g.updatedAt.getTime()).toBeGreaterThanOrEqual(updatedAt2.getTime());
  });

  it('renameGroup updates name and metadata', () => {
    const tenantId = new UUID();
    const actor = new UUID();
    const g = Group.create({ name: 'Old', tenantId }, creator, creator);
    const prevUpdatedAt = g.updatedAt;
    g.renameGroup('New Name', actor);
    expect(g.attributes.name).toBe('New Name');
    expect(g.updatedBy.attributes.value).toBe(actor.attributes.value);
    expect(g.updatedAt.getTime()).toBeGreaterThanOrEqual(prevUpdatedAt.getTime());
  });

  it('updateDescription updates value and metadata', () => {
    const tenantId = new UUID();
    const actor = new UUID();
    const g = Group.create({ name: 'HR', tenantId }, creator, creator);
    const prevUpdatedAt = g.updatedAt;
    g.updateDescription('Human Resources', actor);
    expect(g.attributes.description).toBe('Human Resources');
    expect(g.updatedBy.attributes.value).toBe(actor.attributes.value);
    expect(g.updatedAt.getTime()).toBeGreaterThanOrEqual(prevUpdatedAt.getTime());

    // allow clearing description
    g.updateDescription(null, actor);
    expect(g.attributes.description).toBeNull();
  });

  it('assignRoles updates roleIds and getRoleIds returns values', () => {
    const tenantId = new UUID();
    const actor = new UUID();
    const g = Group.create({ name: 'Dev', tenantId }, creator, creator);
    const role1 = new UUID();
    const role2 = new UUID();
    g.assignRoles([role1, role2], actor);
    expect(g.attributes.roleIds).toEqual([role1, role2]);
    expect(g.getRoleIds()).toEqual([role1, role2]);
  });

  it('getRoleIds returns empty array when none assigned', () => {
    const tenantId = new UUID();
    const g = Group.create({ name: 'Empty', tenantId }, creator, creator);
    expect(g.getRoleIds()).toEqual([]);
  });
});
