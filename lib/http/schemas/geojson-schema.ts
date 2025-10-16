import { Type, type TSchema } from '@sinclair/typebox';

/**
 * GeoJSON bounding box: exactly 4 numbers (2D) or 6 numbers (3D)
 * Reference: https://tools.ietf.org/html/rfc7946#section-5
 */
const bboxSchema = Type.Union(
  [
    Type.Array(Type.Number(), { minItems: 4, maxItems: 4 }),
    Type.Array(Type.Number(), { minItems: 6, maxItems: 6 }),
  ],
  { description: 'GeoJSON bounding box' },
);

/**
 * GeoJSON Position: [longitude, latitude] or [longitude, latitude, altitude]
 * Reference: https://tools.ietf.org/html/rfc7946#section-3.1.1
 */
export const positionSchema: TSchema = Type.Array(Type.Number(), {
  minItems: 2,
  maxItems: 3,
  description: 'GeoJSON Position: [longitude, latitude] or [longitude, latitude, altitude]',
});

/**
 * GeoJSON Point geometry
 * Reference: https://tools.ietf.org/html/rfc7946#section-3.1.2
 */
export const pointSchema: TSchema = Type.Object(
  {
    type: Type.Literal('Point'),
    coordinates: positionSchema,
    bbox: Type.Optional(bboxSchema),
  },
  { description: 'GeoJSON Point geometry' },
);

/**
 * GeoJSON LineString coordinates: array of two or more positions
 * Reference: https://tools.ietf.org/html/rfc7946#section-3.1.4
 */
export const lineStringCoordinatesSchema: TSchema = Type.Array(positionSchema, {
  minItems: 2,
});

/**
 * GeoJSON LineString geometry
 * Reference: https://tools.ietf.org/html/rfc7946#section-3.1.4
 */
export const lineStringSchema: TSchema = Type.Object(
  {
    type: Type.Literal('LineString'),
    coordinates: lineStringCoordinatesSchema,
    bbox: Type.Optional(bboxSchema),
  },
  { description: 'GeoJSON LineString geometry' },
);

/**
 * GeoJSON LinearRing: closed LineString with four or more positions
 * Reference: https://tools.ietf.org/html/rfc7946#section-3.1.6
 */
export const linearRingSchema: TSchema = Type.Array(positionSchema, {
  minItems: 4,
});

/**
 * GeoJSON Polygon geometry
 * Reference: https://tools.ietf.org/html/rfc7946#section-3.1.6
 */
export const polygonSchema: TSchema = Type.Object(
  {
    type: Type.Literal('Polygon'),
    coordinates: Type.Array(linearRingSchema, { minItems: 1 }),
    bbox: Type.Optional(bboxSchema),
  },
  { description: 'GeoJSON Polygon geometry' },
);

/**
 * GeoJSON MultiPoint geometry
 * Reference: https://tools.ietf.org/html/rfc7946#section-3.1.3
 */
export const multiPointSchema: TSchema = Type.Object(
  {
    type: Type.Literal('MultiPoint'),
    coordinates: Type.Array(positionSchema),
    bbox: Type.Optional(bboxSchema),
  },
  { description: 'GeoJSON MultiPoint geometry' },
);

/**
 * GeoJSON MultiLineString geometry
 * Reference: https://tools.ietf.org/html/rfc7946#section-3.1.5
 */
export const multiLineStringSchema: TSchema = Type.Object(
  {
    type: Type.Literal('MultiLineString'),
    coordinates: Type.Array(lineStringCoordinatesSchema),
    bbox: Type.Optional(bboxSchema),
  },
  { description: 'GeoJSON MultiLineString geometry' },
);

/**
 * GeoJSON MultiPolygon geometry
 * Reference: https://tools.ietf.org/html/rfc7946#section-3.1.7
 */
export const multiPolygonSchema: TSchema = Type.Object(
  {
    type: Type.Literal('MultiPolygon'),
    coordinates: Type.Array(
      Type.Array(linearRingSchema, { minItems: 1 }),
      { minItems: 1 },
    ),
    bbox: Type.Optional(bboxSchema),
  },
  { description: 'GeoJSON MultiPolygon geometry' },
);

/**
 * GeoJSON Geometry (union of all geometry types)
 * Reference: https://tools.ietf.org/html/rfc7946#section-3.1
 */
export const geometrySchema: TSchema = Type.Union(
  [
    pointSchema,
    lineStringSchema,
    polygonSchema,
    multiPointSchema,
    multiLineStringSchema,
    multiPolygonSchema,
  ],
  { description: 'GeoJSON Geometry' },
);
