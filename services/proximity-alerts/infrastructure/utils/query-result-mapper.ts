// String-case utilities that mirror the runtime transformations used below
type ToSnakeCase<S extends string> = S extends `${infer H}${infer R}`
  ? H extends Lowercase<H>
    ? `${H}${ToSnakeCase<R>}`
    : `_${Lowercase<H>}${ToSnakeCase<R>}`
  : S;

type ToCamelCase<S extends string> = S extends `${infer H}_${infer R}`
  ? `${H}${Capitalize<ToCamelCase<R>>}`
  : S;

export type ExtractFieldValue<T, K extends string> = K extends keyof T
  ? T[K]
  : ToSnakeCase<K> extends keyof T
    ? T[ToSnakeCase<K>]
    : ToCamelCase<K> extends keyof T
      ? T[ToCamelCase<K>]
      : never;

export class QueryResultMapper {
  static extractField<T extends Record<string, unknown>, K extends string>(
    result: T,
    fieldName: K,
  ): ExtractFieldValue<T, K> | undefined {
    const camelCaseKey = this.toCamelCase(fieldName);
    const snakeCaseKey = this.toSnakeCase(fieldName);

    let value: unknown;
    if (camelCaseKey in result) {
      value = result[camelCaseKey];
    } else if (snakeCaseKey in result) {
      value = result[snakeCaseKey];
    } else {
      return undefined;
    }

    if (value === undefined) {
      return undefined;
    }

    return value as ExtractFieldValue<T, K>;
  }

  private static toCamelCase(str: string): string {
    return str.replace(/_([a-z])/g, (_, letter) => letter.toUpperCase());
  }

  private static toSnakeCase(str: string): string {
    return str.replace(/[A-Z]/g, letter => `_${letter.toLowerCase()}`);
  }
}
