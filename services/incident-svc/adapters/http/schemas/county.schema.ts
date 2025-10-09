import { Type } from '@sinclair/typebox';

const countyItemSchema = Type.Object({
  id: Type.String({ format: 'uuid' }),
  stateId: Type.String({ format: 'uuid' }),
  fipsCounty: Type.String(),
  fipsCode: Type.String(),
  name: Type.String(),
});

export const countyListResponseSchema = Type.Object({
  counties: Type.Array(countyItemSchema),
});
