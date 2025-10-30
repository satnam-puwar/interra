import type { TSchema } from '@sinclair/typebox';
import { TypeCompiler } from '@sinclair/typebox/compiler';

export interface ValidationResult {
  ok: boolean;
  errors?: unknown[];
}

export function validateAgainstSchema(schema: TSchema, data: unknown): ValidationResult {
  const C = TypeCompiler.Compile(schema);
  const ok = C.Check(data);
  if (ok) return { ok };
  return { ok, errors: [...C.Errors(data)] };
}
