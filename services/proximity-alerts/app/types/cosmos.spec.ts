import { describe, it, expect } from 'vitest';
import {
  isCosmosError,
  isThroughputLimitError,
  getCosmosSubStatus,
  CosmosErrorCode,
  CosmosSubStatus,
  type CosmosError,
} from './cosmos';

// Minimal helper to create Error instances with CosmosError shape
const makeError = (overrides: Partial<CosmosError> = {}): CosmosError => {
  const base = new Error('boom') as CosmosError;
  Object.assign(base, overrides);
  return base;
};

describe('cosmos types/helpers', () => {
  it('isCosmosError detects cosmos-shaped errors only', () => {
    const good = makeError({ code: 400, substatus: CosmosSubStatus.ContainerThroughputLimit });
    const bad1 = new Error('nope');
    // no explicit code/substatus properties present
    const bad2 = makeError({});
    const bad3 = { code: 400, substatus: CosmosSubStatus.AccountThroughputLimit } as unknown;

    expect(isCosmosError(good)).toBe(true);
    expect(isCosmosError(bad1)).toBe(false);
    expect(isCosmosError(bad2)).toBe(false);
    expect(isCosmosError(bad3)).toBe(false);
  });

  it('isThroughputLimitError matches 400 with throughput substatus values', () => {
    const e1 = makeError({
      code: CosmosErrorCode.BadRequest,
      substatus: CosmosSubStatus.AccountThroughputLimit,
    });
    const e2 = makeError({
      code: CosmosErrorCode.BadRequest,
      substatus: CosmosSubStatus.DatabaseThroughputLimit,
    });
    const e3 = makeError({
      code: CosmosErrorCode.BadRequest,
      substatus: CosmosSubStatus.ContainerThroughputLimit,
    });

    const not400 = makeError({
      code: CosmosErrorCode.TooManyRequests,
      substatus: CosmosSubStatus.ContainerThroughputLimit,
    });
    const wrongSub = makeError({ code: CosmosErrorCode.BadRequest, substatus: 12345 });

    expect(isThroughputLimitError(e1)).toBe(true);
    expect(isThroughputLimitError(e2)).toBe(true);
    expect(isThroughputLimitError(e3)).toBe(true);

    expect(isThroughputLimitError(not400)).toBe(false);
    expect(isThroughputLimitError(wrongSub)).toBe(false);
  });

  it('getCosmosSubStatus prefers error.substatus then falls back to headers', () => {
    const withSub = makeError({ substatus: CosmosSubStatus.DatabaseThroughputLimit });
    const withHeader = makeError({ headers: { 'x-ms-substatus': '1028' } });
    const none = makeError();

    expect(getCosmosSubStatus(withSub)).toBe(CosmosSubStatus.DatabaseThroughputLimit);
    expect(getCosmosSubStatus(withHeader)).toBe('1028');
    expect(getCosmosSubStatus(none)).toBeUndefined();
  });
});
