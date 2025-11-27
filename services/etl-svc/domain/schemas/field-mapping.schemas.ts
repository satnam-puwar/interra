import { Type, type Static } from '@sinclair/typebox';

/**
 * Transformation types that can be applied to field mappings
 */
export enum Transformation {
  // String transformations
  Trim = 'Trim',
  Concatenate = 'Concatenate',
  Split = 'Split',
  Substring = 'Substring',
  Replace = 'Replace',
  CaseTransform = 'CaseTransform',

  // Type conversions
  ToString = 'ToString',
  ToInteger = 'ToInteger',
  ToFloat = 'ToFloat',
  ToBoolean = 'ToBoolean',

  // Date/time transformations
  ToDate = 'ToDate',
  DateOffset = 'DateOffset',
  DateFormat = 'DateFormat',
  TimezoneConvert = 'TimezoneConvert',

  // Geospatial transformations
  GeocodeAddress = 'GeocodeAddress',
  ReverseGeocode = 'ReverseGeocode',
  DeriveDistrict = 'DeriveDistrict',

  // Conditional/default transformations
  DefaultValue = 'DefaultValue',
  Coalesce = 'Coalesce',
}

/**
 * Base transformation schema with common fields
 */
const baseTransformationSchema = Type.Object({
  transformation: Type.Enum(Transformation),
  order: Type.Integer({ minimum: 0 }),
});

/**
 * Trim - Remove whitespace from start and end of string
 */
export const trimTransformationSchema = Type.Intersect([
  baseTransformationSchema,
  Type.Object({
    transformation: Type.Literal(Transformation.Trim),
    args: Type.Object({
      characters: Type.Optional(Type.String()),
    }),
  }),
]);

/**
 * Concatenate - Join multiple field values
 */
export const concatenateTransformationSchema = Type.Intersect([
  baseTransformationSchema,
  Type.Object({
    transformation: Type.Literal(Transformation.Concatenate),
    args: Type.Object({
      fields: Type.Array(Type.String(), { minItems: 2 }),
      separator: Type.Optional(Type.String()),
    }),
  }),
]);

/**
 * Split - Split string into array
 */
export const splitTransformationSchema = Type.Intersect([
  baseTransformationSchema,
  Type.Object({
    transformation: Type.Literal(Transformation.Split),
    args: Type.Object({
      delimiter: Type.String(),
      index: Type.Optional(Type.Integer({ minimum: 0 })),
    }),
  }),
]);

/**
 * Substring - Extract portion of string
 */
export const substringTransformationSchema = Type.Intersect([
  baseTransformationSchema,
  Type.Object({
    transformation: Type.Literal(Transformation.Substring),
    args: Type.Object({
      start: Type.Integer({ minimum: 0 }),
      length: Type.Optional(Type.Integer({ minimum: 1 })),
    }),
  }),
]);

/**
 * Replace - Replace text in string
 */
export const replaceTransformationSchema = Type.Intersect([
  baseTransformationSchema,
  Type.Object({
    transformation: Type.Literal(Transformation.Replace),
    args: Type.Object({
      pattern: Type.String(),
      replacement: Type.String(),
      isRegex: Type.Optional(Type.Boolean()),
      global: Type.Optional(Type.Boolean()),
    }),
  }),
]);

/**
 * CaseTransform - Change string case
 */
export const caseTransformTransformationSchema = Type.Intersect([
  baseTransformationSchema,
  Type.Object({
    transformation: Type.Literal(Transformation.CaseTransform),
    args: Type.Object({
      case: Type.Union([
        Type.Literal('upper'),
        Type.Literal('lower'),
        Type.Literal('title'),
        Type.Literal('camel'),
        Type.Literal('snake'),
        Type.Literal('kebab'),
      ]),
    }),
  }),
]);

/**
 * ToString - Convert value to string
 */
export const toStringTransformationSchema = Type.Intersect([
  baseTransformationSchema,
  Type.Object({
    transformation: Type.Literal(Transformation.ToString),
    args: Type.Object({
      format: Type.Optional(Type.String()),
    }),
  }),
]);

/**
 * ToInteger - Convert value to integer
 */
export const toIntegerTransformationSchema = Type.Intersect([
  baseTransformationSchema,
  Type.Object({
    transformation: Type.Literal(Transformation.ToInteger),
    args: Type.Object({
      radix: Type.Optional(Type.Integer({ minimum: 2, maximum: 36 })),
      fallback: Type.Optional(Type.Integer()),
    }),
  }),
]);

/**
 * ToFloat - Convert value to float
 */
export const toFloatTransformationSchema = Type.Intersect([
  baseTransformationSchema,
  Type.Object({
    transformation: Type.Literal(Transformation.ToFloat),
    args: Type.Object({
      precision: Type.Optional(Type.Integer({ minimum: 0 })),
      fallback: Type.Optional(Type.Number()),
    }),
  }),
]);

/**
 * ToBoolean - Convert value to boolean
 */
export const toBooleanTransformationSchema = Type.Intersect([
  baseTransformationSchema,
  Type.Object({
    transformation: Type.Literal(Transformation.ToBoolean),
    args: Type.Object({
      trueValues: Type.Optional(Type.Array(Type.String())),
      falseValues: Type.Optional(Type.Array(Type.String())),
      fallback: Type.Optional(Type.Boolean()),
    }),
  }),
]);

/**
 * ToDate - Convert value to date
 */
export const toDateTransformationSchema = Type.Intersect([
  baseTransformationSchema,
  Type.Object({
    transformation: Type.Literal(Transformation.ToDate),
    args: Type.Object({
      inputFormat: Type.Optional(Type.String()),
      timezone: Type.Optional(Type.String()),
    }),
  }),
]);

/**
 * DateOffset - Add/subtract time from date
 */
export const dateOffsetTransformationSchema = Type.Intersect([
  baseTransformationSchema,
  Type.Object({
    transformation: Type.Literal(Transformation.DateOffset),
    args: Type.Object({
      years: Type.Optional(Type.Integer()),
      months: Type.Optional(Type.Integer()),
      days: Type.Optional(Type.Integer()),
      hours: Type.Optional(Type.Integer()),
      minutes: Type.Optional(Type.Integer()),
      seconds: Type.Optional(Type.Integer()),
    }),
  }),
]);

/**
 * DateFormat - Format date as string
 */
export const dateFormatTransformationSchema = Type.Intersect([
  baseTransformationSchema,
  Type.Object({
    transformation: Type.Literal(Transformation.DateFormat),
    args: Type.Object({
      format: Type.String(),
      timezone: Type.Optional(Type.String()),
    }),
  }),
]);

/**
 * TimezoneConvert - Convert date between timezones
 */
export const timezoneConvertTransformationSchema = Type.Intersect([
  baseTransformationSchema,
  Type.Object({
    transformation: Type.Literal(Transformation.TimezoneConvert),
    args: Type.Object({
      fromTimezone: Type.String(),
      toTimezone: Type.String(),
    }),
  }),
]);

/**
 * GeocodeAddress - Convert address to coordinates
 */
export const geocodeAddressTransformationSchema = Type.Intersect([
  baseTransformationSchema,
  Type.Object({
    transformation: Type.Literal(Transformation.GeocodeAddress),
    args: Type.Object({
      provider: Type.Optional(Type.String()),
      addressFields: Type.Optional(Type.Array(Type.String())),
    }),
  }),
]);

/**
 * ReverseGeocode - Convert coordinates to address
 */
export const reverseGeocodeTransformationSchema = Type.Intersect([
  baseTransformationSchema,
  Type.Object({
    transformation: Type.Literal(Transformation.ReverseGeocode),
    args: Type.Object({
      latField: Type.String(),
      lonField: Type.String(),
      provider: Type.Optional(Type.String()),
    }),
  }),
]);

/**
 * DeriveDistrict - Determine district from coordinates
 */
export const deriveDistrictTransformationSchema = Type.Intersect([
  baseTransformationSchema,
  Type.Object({
    transformation: Type.Literal(Transformation.DeriveDistrict),
    args: Type.Object({
      latField: Type.String(),
      lonField: Type.String(),
      districtType: Type.Optional(Type.String()),
    }),
  }),
]);

/**
 * DefaultValue - Provide fallback value if field is null/undefined
 */
export const defaultValueTransformationSchema = Type.Intersect([
  baseTransformationSchema,
  Type.Object({
    transformation: Type.Literal(Transformation.DefaultValue),
    args: Type.Object({
      value: Type.Unknown(),
    }),
  }),
]);

/**
 * Coalesce - Return first non-null value from list of fields
 */
export const coalesceTransformationSchema = Type.Intersect([
  baseTransformationSchema,
  Type.Object({
    transformation: Type.Literal(Transformation.Coalesce),
    args: Type.Object({
      fields: Type.Array(Type.String(), { minItems: 2 }),
    }),
  }),
]);

/**
 * Union of all transformation schemas
 */
export const transformationConfigSchema = Type.Union([
  trimTransformationSchema,
  concatenateTransformationSchema,
  splitTransformationSchema,
  substringTransformationSchema,
  replaceTransformationSchema,
  caseTransformTransformationSchema,
  toStringTransformationSchema,
  toIntegerTransformationSchema,
  toFloatTransformationSchema,
  toBooleanTransformationSchema,
  toDateTransformationSchema,
  dateOffsetTransformationSchema,
  dateFormatTransformationSchema,
  timezoneConvertTransformationSchema,
  geocodeAddressTransformationSchema,
  reverseGeocodeTransformationSchema,
  deriveDistrictTransformationSchema,
  defaultValueTransformationSchema,
  coalesceTransformationSchema,
]);

export type TransformationConfig = Static<typeof transformationConfigSchema>;

/**
 * Field mapping schema with transformations
 */
export const fieldMappingSchema = Type.Object({
  sourcePath: Type.String({ minLength: 1 }),
  destinationPath: Type.String({ minLength: 1 }),
  transformations: Type.Optional(Type.Array(transformationConfigSchema)),
});

export type FieldMappingConfig = Static<typeof fieldMappingSchema>;

/**
 * Array of field mappings
 */
export const fieldMappingsArraySchema = Type.Array(fieldMappingSchema);

export type FieldMappingsConfig = Static<typeof fieldMappingsArraySchema>;
