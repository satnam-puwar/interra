import type { TIntersect, TObject, TString } from '@sinclair/typebox';
import { Type } from '@sinclair/typebox';

export const createEntitySchema = <T extends TObject | TIntersect>(
  attributes: T,
): TObject<{
  id: TString;
  createdAt: TString;
  updatedAt: TString;
  createdBy: TString;
  updatedBy: TString;
  attributes: T;
}> => {
  return Type.Object({
    id: Type.String({ format: 'uuid' }),
    createdAt: Type.String({ format: 'date-time' }),
    updatedAt: Type.String({ format: 'date-time' }),
    createdBy: Type.String({ format: 'uuid' }),
    updatedBy: Type.String({ format: 'uuid' }),
    attributes,
  });
};
