export type ExtractFieldValue<T, K extends string> =
  T extends Record<K, infer V>
    ? V
    : T extends Record<`${K}_${string}`, infer V>
      ? V
      : T extends Record<`${K}${string}`, infer V>
        ? V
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
