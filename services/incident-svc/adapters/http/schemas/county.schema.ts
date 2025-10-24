import { Type } from '@sinclair/typebox';

export const countyItemSchema = Type.Object({
  id: Type.String({ format: 'uuid' }),
  stateId: Type.String({ format: 'uuid' }),
  fipsCounty: Type.String(),
  fipsCode: Type.String(),
  name: Type.String(),
});

export const countyDetailsSchema = Type.Object({
  id: Type.String({ format: 'uuid' }),
  name: Type.String(),
  stateId: Type.String({ format: 'uuid' }),
});

export const countyListResponseSchema = Type.Object({
  counties: Type.Array(countyItemSchema),
});
