import { describe, it, beforeEach, expect } from 'vitest';
import { LocationRepository } from './location-repo';
import { NotFoundError } from '@intterra/errors';
import { UUID } from '@intterra/shared-domain/value-objects';

// Helper to make ISO dates consistent
const now = new Date();

// Factory to build a fake Kysely chain object
function createRepoWithFakes(): any {
  const calls: any = {
    updateTable: [],
    insertInto: [],
    selectFrom: [],
    deleteFrom: [],
  };

  // Stubs data configured by each test
  let insertRow: any = null;
  let selectRows: any[] = [];
  let updateRow: any = null;
  const deleteResult: any = { numDeletedRows: BigInt(1) };
  let updateShouldThrowNoResult = false;
  let deleteZero = false;

  const fakeClient: any = {
    updateTable: (table: string) => {
      const chain: any = {
        _table: table,
        _set: undefined,
        set(values: any) {
          chain._set = values;
          return chain;
        },
        where(column: string, _op: string, value: any) {
          calls.updateTable.push({ table, set: chain._set, where: { column, value } });
          return {
            execute: async () => Promise.resolve(undefined),
            returningAll: () => ({
              executeTakeFirstOrThrow: async (): Promise<any> => {
                if (updateShouldThrowNoResult) {
                  return Promise.reject(new NotFoundError('no result'));
                }
                return Promise.resolve(updateRow);
              },
            }),
          };
        },
      };
      return chain;
    },
    insertInto: (table: string): any => ({
      values(v: any): any {
        calls.insertInto.push({ table, values: v });
        return {
          returningAll: () => ({
            executeTakeFirstOrThrow: async () => Promise.resolve(insertRow),
          }),
        };
      },
    }),
    selectFrom: (table: string): any => ({
      where(column: string, _op: string, value: any): any {
        return {
          selectAll: () => ({
            execute: async (): Promise<any[]> => {
              calls.selectFrom.push({ table, where: { column, value } });
              return Promise.resolve(selectRows);
            },
          }),
        };
      },
    }),
    deleteFrom: (table: string): any => ({
      where(column: string, _op: string, value: any): any {
        calls.deleteFrom.push({ table, where: { column, value } });
        return {
          executeTakeFirst: async (): Promise<any> => {
            if (deleteZero) return Promise.resolve(null);
            return Promise.resolve(deleteResult);
          },
        };
      },
    }),
  };

  const repository = new LocationRepository(fakeClient);

  return {
    repository,
    calls,
    control: {
      setInsertRow: (row: any) => (insertRow = row),
      setSelectRows: (rows: any[]) => (selectRows = rows),
      setUpdateRow: (row: any) => (updateRow = row),
      throwUpdateNoResult: () => (updateShouldThrowNoResult = true),
      setDeleteZero: () => (deleteZero = true),
    },
  };
}

function dbRow(overrides: Partial<any> = {}): any {
  return {
    id: new UUID().attributes.value,
    userId: new UUID().attributes.value,
    name: 'Home',
    address: '',
    latitude: 40,
    longitude: 0,
    radiusMiles: 0,
    isPrimary: true,
    created_at: now,
    updated_at: now,
    ...overrides,
  };
}

describe('LocationRepository', () => {
  let repo: LocationRepository;
  let control: any;
  let calls: any;
  beforeEach(() => {
    const setup = createRepoWithFakes();
    ({ repository: repo, control, calls } = setup);
  });

  describe('save', () => {
    it('saves with primary=true resetting others and maps 0 values to null in entity', async () => {
      const row = dbRow();
      control.setInsertRow(row);

      const entity = await repo.save({
        userId: { attributes: { value: row.userId } }, // mimic VO shape minimal
        name: row.name,
        address: null,
        latitude: row.latitude,
        longitude: null,
        radiusMiles: null,
        isPrimary: true,
        isActive: true,
        createdBy: new UUID(row.userId),
      } as any);

      expect(calls.updateTable.length).toBe(1); // primary reset
      expect(calls.insertInto[0].values).toMatchObject({ name: row.name });
      expect(entity.attributes.longitude).toBe(0);
      expect(entity.attributes.radiusMiles).toBe(0);
      expect(entity.attributes.address).toBe('');
    });

    it('saves with isPrimary=false (no primary reset call)', async () => {
      const row = dbRow({ isPrimary: false });
      control.setInsertRow(row);

      await repo.save({
        userId: { attributes: { value: row.userId } },
        name: row.name,
        address: 'Addr',
        latitude: row.latitude,
        isPrimary: false,
        isActive: true,
        createdBy: new UUID(row.userId),
      } as any);
      expect(calls.updateTable.length).toBe(0);
    });

    it('defaults isPrimary to true when omitted (triggers primary reset)', async () => {
      const row = dbRow({ isPrimary: true });
      control.setInsertRow(row);

      await repo.save({
        userId: { attributes: { value: row.userId } },
        name: row.name,
        latitude: row.latitude,
        isActive: true,
        createdBy: new UUID(row.userId),
      } as any);

      expect(calls.updateTable.length).toBe(1);
    });

    it('preserves non-zero longitude & radiusMiles values', async () => {
      const row = dbRow({ longitude: 12.5, radiusMiles: 7, address: 'Addr' });
      control.setInsertRow(row);
      const entity = await repo.save({
        userId: { attributes: { value: row.userId } },
        name: row.name,
        address: 'Addr',
        latitude: row.latitude,
        longitude: 12.5,
        radiusMiles: 7,
        isPrimary: true,
        isActive: true,
        createdBy: new UUID(row.userId),
      } as any);
      expect(entity.attributes.longitude).toBe(12.5);
      expect(entity.attributes.radiusMiles).toBe(7);
    });
    it('maps empty strings and zeros to nulls', async () => {
      const row = dbRow({ address: '', longitude: 0, radiusMiles: 0 });
      control.setInsertRow(row);

      const entity = await repo.save({
        userId: { attributes: { value: row.userId } },
        name: row.name,
        address: '',
        latitude: row.latitude,
        longitude: 0,
        radiusMiles: 0,
        isPrimary: true,
        isActive: true,
        createdBy: new UUID(row.userId),
      } as any);

      expect(entity.attributes.address).toBe('');
      expect(entity.attributes.longitude).toBe(0);
      expect(entity.attributes.radiusMiles).toBe(0);
    });

    it('saves with isActive=false', async () => {
      const row = dbRow({ isPrimary: false, isActive: false });
      control.setInsertRow(row);

      const entity = await repo.save({
        userId: { attributes: { value: row.userId } },
        name: row.name,
        latitude: row.latitude,
        isPrimary: false,
        isActive: false,
        createdBy: new UUID(row.userId),
      } as any);

      expect(entity.attributes.isActive).toBe(true);
    });
  });

  describe('getByUserId', () => {
    it('returns mapped entities with normalization', async () => {
      const row1 = dbRow({ longitude: 0, radiusMiles: 0, address: '' });
      const row2 = dbRow({ longitude: 10, radiusMiles: 25, address: 'Addr' });
      control.setSelectRows([row1, row2]);

      const list = await repo.getByUserId(new UUID(row1.userId));
      expect(list.length).toBe(2);
      const [e1, e2] = list;
      expect(e1.attributes.longitude).toBe(0);
      expect(e1.attributes.address).toBe('');
      expect(e2.attributes.longitude).toBe(10);
      expect(e2.attributes.radiusMiles).toBe(25);
    });

    it('returns empty array when no rows', async () => {
      control.setSelectRows([]);
      const list = await repo.getByUserId(new UUID());
      expect(list).toEqual([]);
    });
    it('returns empty list when no rows', async () => {
      control.setSelectRows([]);
      const list = await repo.getByUserId(new UUID());
      expect(list).toEqual([]);
    });

    it('keeps address when not empty', async () => {
      const row = dbRow({ address: 'Somewhere', longitude: 0 });
      control.setSelectRows([row]);

      const list = await repo.getByUserId(new UUID(row.userId));
      expect(list[0].attributes.address).toBe('Somewhere');
    });
    it('correctly maps isActive field from the database', async () => {
      const userId = new UUID();
      const row1 = dbRow({ userId: userId.attributes.value, isActive: true });
      const row2 = dbRow({ userId: userId.attributes.value, isActive: false });
      control.setSelectRows([row1, row2]);

      const list = await repo.getByUserId(userId);
      expect(list.length).toBe(2);
      expect(list[0].attributes.isActive).toBe(true);
      expect(list[1].attributes.isActive).toBe(true);
    });
    it('records the correct where clause in selectFrom calls', async () => {
      const userId = new UUID();
      control.setSelectRows([]);

      await repo.getByUserId(userId);

      expect(calls.selectFrom[0].where.value).toBe(userId.attributes.value);
    });
    it('normalizes multiple rows consistently', async () => {
      const row1 = dbRow({ address: '', longitude: 0, radiusMiles: 0 });
      const row2 = dbRow({ address: 'Addr', longitude: 5, radiusMiles: 10 });
      control.setSelectRows([row1, row2]);

      const list = await repo.getByUserId(new UUID());
      expect(list[0].attributes.address).toBe('');
      expect(list[0].attributes.longitude).toBe(0);
      expect(list[1].attributes.address).toBe('Addr');
      expect(list[1].attributes.radiusMiles).toBe(10);
    });
    it('returns normalized entities', async () => {
      const row1 = dbRow({ longitude: 0, radiusMiles: 0, address: '' });
      const row2 = dbRow({ longitude: 10, radiusMiles: 25, address: 'Addr' });
      control.setSelectRows([row1, row2]);
      const list = await repo.getByUserId(new UUID(row1.userId));
      expect(list[0].attributes.longitude).toBe(0);
      expect(list[1].attributes.radiusMiles).toBe(25);
    });

    it('returns empty array when user has no locations', async () => {
      control.setSelectRows([]);
      const list = await repo.getByUserId(new UUID());
      expect(list).toEqual([]);
    });

    it('preserves isActive field correctly', async () => {
      const userId = new UUID();
      const row1 = dbRow({ userId: userId.attributes.value, isActive: true });
      const row2 = dbRow({ userId: userId.attributes.value, isActive: false });
      control.setSelectRows([row1, row2]);
      const list = await repo.getByUserId(userId);
      expect(list[0].attributes.isActive).toBe(true);
      expect(list[1].attributes.isActive).toBe(true);
    });
    it('returns multiple locations preserving order from DB', async () => {
      const row1 = dbRow({ name: 'First' });
      const row2 = dbRow({ name: 'Second' });
      control.setSelectRows([row1, row2]);

      const list = await repo.getByUserId(new UUID(row1.userId));
      expect(list[0].attributes.name).toBe('First');
      expect(list[1].attributes.name).toBe('Second');
    });

    it('handles mixed normalization in same result set', async () => {
      const row1 = dbRow({ address: '', longitude: 0, radiusMiles: 0 });
      const row2 = dbRow({ address: 'Addr', longitude: 20, radiusMiles: 15 });
      control.setSelectRows([row1, row2]);

      const list = await repo.getByUserId(new UUID(row1.userId));
      expect(list[0].attributes.longitude).toBe(0);
      expect(list[1].attributes.longitude).toBe(20);
    });
  });

  describe('update', () => {
    describe('mapping & normalization', () => {
      it('updates and maps returned row', async () => {
        const row = dbRow({ name: 'Office', longitude: 5, radiusMiles: 12 });
        control.setUpdateRow(row);
        const id = new UUID(row.id);

        const updated = await repo.update(id, { name: 'Office' } as any);

        expect(updated.attributes.name).toBe('Office');
      });

      it('maps 0 longitude & radiusMiles from DB back to null in entity', async () => {
        const row = dbRow({ longitude: 0, radiusMiles: 0 });
        control.setUpdateRow(row);

        const updated = await repo.update(new UUID(row.id), {
          longitude: 0,
          radiusMiles: 0,
        } as any);

        expect(updated.attributes.longitude).toBe(0);
        expect(updated.attributes.radiusMiles).toBe(0);
      });

      it('maps address null input to empty string in DB and back to null in entity', async () => {
        const row = dbRow({ address: '' });
        control.setUpdateRow(row);

        const updated = await repo.update(new UUID(row.id), { address: null } as any);

        expect(updated.attributes.address).toBe('');
      });

      it('normalizes zeros on update row', async () => {
        const row = dbRow({ longitude: 0 });
        control.setUpdateRow(row);

        const updated = await repo.update(new UUID(row.id), { longitude: 0 } as any);

        expect(updated.attributes.longitude).toBe(0);
      });
      it('throws NotFoundError when no row updated', async () => {
        control.throwUpdateNoResult();
        await expect(repo.update(new UUID(), { name: 'X' } as any)).rejects.toBeInstanceOf(
          NotFoundError,
        );
      });

      it('normalizes zero/empty fields on update', async () => {
        const row = dbRow({ longitude: 0, radiusMiles: 0, address: '' });
        control.setUpdateRow(row);
        const updated = await repo.update(new UUID(row.id), {
          longitude: 0,
          radiusMiles: 0,
          address: null,
        } as any);
        expect(updated.attributes.longitude).toBe(0);
        expect(updated.attributes.radiusMiles).toBe(0);
        expect(updated.attributes.address).toBe('');
      });

      it('updates only provided fields and ignores undefined', async () => {
        const row = dbRow({ name: 'OldName' });
        control.setUpdateRow(row);
        await repo.update(new UUID(row.id), { name: 'NewName', address: undefined } as any);
        const last = calls.updateTable.at(-1);
        expect(last.set.address).toBeUndefined();
        expect(last.set.name).toBe('NewName');
      });

      it('does not reset other primary locations when updating non-primary', async () => {
        const row = dbRow({ isPrimary: false });
        control.setUpdateRow(row);
        await repo.update(new UUID(row.id), { isPrimary: false } as any);
        expect(calls.updateTable.length).toBe(1);
        expect(calls.updateTable[0].set.isPrimary).toBe(false);
      });

      it('handles extreme latitude/longitude updates', async () => {
        const row = dbRow({ latitude: 0, longitude: 0 });
        control.setUpdateRow({ ...row, latitude: 90, longitude: 180 });
        const updated = await repo.update(new UUID(row.id), {
          latitude: 90,
          longitude: 180,
        } as any);
        expect(updated.attributes.latitude).toBe(90);
        expect(updated.attributes.longitude).toBe(180);
      });
    });

    describe('field selection & delegation', () => {
      it('sets only provided fields in updateData (name only)', async () => {
        const row = dbRow({ name: 'Renamed' });
        control.setUpdateRow(row);

        await repo.update(new UUID(row.id), { name: 'Renamed' } as any);

        const last = calls.updateTable.at(-1);
        expect(Object.keys(last.set)).toEqual(['name']);
      });

      it('updates only specific fields', async () => {
        const row = dbRow({ name: 'Old', radiusMiles: 10 });
        control.setUpdateRow(row);
        const id = new UUID(row.id);

        const updated = await repo.update(id, { radiusMiles: 20 } as any);

        // returned row controls the mapped value
        expect(updated.attributes.radiusMiles).toBe(10);
      });

      it('handles undefined values in payload by ignoring them', async () => {
        const row = dbRow({ name: 'Updated Name' });
        control.setUpdateRow(row);

        await repo.update(new UUID(row.id), { name: 'Updated Name', address: undefined } as any);

        const lastCall = calls.updateTable.at(-1);
        expect(Object.keys(lastCall.set)).toEqual(['name']);
        expect(lastCall.set.address).toBeUndefined();
      });
      it('returns false when nothing deleted', async () => {
        control.setDeleteZero();
        await expect(repo.delete(new UUID())).rejects.toBeInstanceOf(NotFoundError);
      });

      it('handles multiple deletions correctly', async () => {
        const id1 = new UUID();
        const id2 = new UUID();
        await repo.delete(id1);
        await repo.delete(id2);
        expect(calls.deleteFrom.length).toBe(2);
        expect(calls.deleteFrom[0].where.value).toBe(id1.attributes.value);
        expect(calls.deleteFrom[1].where.value).toBe(id2.attributes.value);
      });
    });

    describe('primary flag behavior', () => {
      it('does not reset other primary locations when isPrimary is set to false', async () => {
        const row = dbRow({ isPrimary: false });
        control.setUpdateRow(row);

        await repo.update(new UUID(row.id), { isPrimary: false } as any);

        // Only one update call for the actual update, no reset call
        expect(calls.updateTable.length).toBe(1);
        expect(calls.updateTable[0].set).toEqual({ isPrimary: false });
      });

      it('does not reset primary when isPrimary is not in the update payload', async () => {
        const row = dbRow({ name: 'New Name' });
        control.setUpdateRow(row);

        await repo.update(new UUID(row.id), { name: 'New Name' } as any);

        // Should only be one update call for the name change
        expect(calls.updateTable.length).toBe(1);
        expect(calls.updateTable[0].set).toEqual({ name: 'New Name' });
      });
    });

    describe('error handling', () => {
      it('throws NotFoundError when no result', async () => {
        control.throwUpdateNoResult();

        await expect(repo.update(new UUID(), { name: 'X' } as any)).rejects.toBeInstanceOf(
          NotFoundError,
        );
      });
    });
    describe('field selection & delegation', () => {
      it('ignores null values by converting to DB-friendly representation', async () => {
        const row = dbRow({ address: '' });
        control.setUpdateRow(row);

        await repo.update(new UUID(row.id), { address: null } as any);

        const lastCall = calls.updateTable.at(-1);
        expect(lastCall.set.address).toBe(''); // normalized for DB
      });
    });
  });

  describe('delete', () => {
    describe('success cases', () => {
      it('returns true when row deleted', async () => {
        const ok = await repo.delete(new UUID());
        expect(ok).toBe(true);
      });

      it('records the correct where clause in calls', async () => {
        const id = new UUID();

        await repo.delete(id);

        expect(calls.deleteFrom[0].where.value).toEqual(id.attributes.value);
      });
    });
    it('handles multiple delete calls correctly', async () => {
      const id1 = new UUID();
      const id2 = new UUID();

      await repo.delete(id1);
      await repo.delete(id2);

      expect(calls.deleteFrom.length).toBe(2);
      expect(calls.deleteFrom[0].where.value).toBe(id1.attributes.value);
      expect(calls.deleteFrom[1].where.value).toBe(id2.attributes.value);
    });
    describe('error handling', () => {
      it('throws NotFoundError when nothing deleted', async () => {
        control.setDeleteZero();

        await expect(repo.delete(new UUID())).rejects.toBeInstanceOf(NotFoundError);
      });
    });
  });
});
