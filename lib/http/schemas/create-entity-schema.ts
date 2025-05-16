import type { TObject, TString } from '@sinclair/typebox';
import { Type } from '@sinclair/typebox';

export const createEntitySchema = <T extends TObject>(attributes: T): TObject<{
  id: TString;
  attributes: T;
  createdAt: TString;
  updatedAt: TString;
}> => {
  return Type.Object({
    id: Type.String({ format: 'uuid' }),
    attributes,
    createdAt: Type.String({ format: 'date-time' }),
    updatedAt: Type.String({ format: 'date-time' }),
  });
};
