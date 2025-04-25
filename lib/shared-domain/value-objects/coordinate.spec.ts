import { describe, it, expect } from 'vitest';
import { Coordinate } from './coordinate';

describe('Coordinate', () => {
  it('should create from x and y', () => {
    const coord = new Coordinate({ x: 10, y: 20 });
    expect(coord.x).toBe(10);
    expect(coord.y).toBe(20);
    expect(coord.lat).toBe(10);
    expect(coord.lon).toBe(20);
  });

  it('should create from lat and lon', () => {
    const coord = new Coordinate({ lat: 50, lon: 60 });
    expect(coord.lat).toBe(50);
    expect(coord.lon).toBe(60);
    expect(coord.x).toBe(50);
    expect(coord.y).toBe(60);
  });

  it('should throw on invalid input', () => {
    // @ts-expect-error
    expect(() => new Coordinate({ foo: 1, bar: 2 })).toThrow();
  });
});
