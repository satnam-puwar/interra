import { Type } from '@sinclair/typebox';

export const countySchema = Type.Object({
  id: Type.String({ format: 'uuid' }),
  attributes: Type.Object({
    stateId: Type.String({ format: 'uuid' }),
    fipsCounty: Type.String(),
    fipsCode: Type.String(),
    name: Type.String(),
  }),
});

export const countyListResponseSchema = Type.Array(countySchema);
