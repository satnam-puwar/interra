import { Type } from '@sinclair/typebox';
import type { TString } from '@sinclair/typebox';

export const uuidPattern =
  '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$';

export function uuidString(): TString {
  return Type.String({ pattern: uuidPattern });
}
