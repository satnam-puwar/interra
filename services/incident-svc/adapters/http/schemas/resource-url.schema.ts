import { Type } from '@sinclair/typebox';
import { createEntitySchema } from '@intterra/http';

const resourceUrlAttributes = Type.Object({
  incidentId: Type.String({ format: 'uuid' }),
  name: Type.String(),
  link: Type.String(),
});

export const resourceUrlSchema = createEntitySchema(resourceUrlAttributes);
