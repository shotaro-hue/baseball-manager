import { expect, it } from 'vitest';
import { canonicalEconomy } from '../saveload';

it('preserves the canonical save fence bytes for key order, numeric keys and unknown legacy data', () => {
  const value = JSON.parse('{"z":{"__proto__":{"kept":true},"constructor":"legacy","10":"ten","2":"two","01":"one"},"a":[3,null,{"y":2,"x":1}]}');
  expect(canonicalEconomy(value)).toBe('{"a":[3,null,{"x":1,"y":2}],"z":{"2":"two","10":"ten","01":"one","__proto__":{"kept":true},"constructor":"legacy"}}');
  expect(Object.hasOwn(value.z, '__proto__')).toBe(true);
  expect(Object.getPrototypeOf(value.z)).toBe(Object.prototype);
  expect({}.kept).toBeUndefined();
});

it('retains JSON omission, scalar, array and toJSON behavior', () => {
  const value = { absent: undefined, number: NaN, zero: -0, date: new Date('2026-12-18T00:00:00Z'),
    array: [undefined, , Infinity, () => {}], custom: { toJSON(key) { return { z: key, a: true }; } } };
  expect(canonicalEconomy(value)).toBe('{"array":[null,null,null,null],"custom":{"a":true,"z":"custom"},"date":"2026-12-18T00:00:00.000Z","number":null,"zero":0}');
});

it('reads each source property once in the same sorted order before traversing children', () => {
  const reads = [], source = {};
  Object.defineProperties(source, {
    z: { enumerable: true, get() { reads.push('z'); return 2; } },
    a: { enumerable: true, get() { reads.push('a'); return { toJSON() { reads.push('child'); return 1; } }; } },
  });
  expect(canonicalEconomy(source)).toBe('{"a":1,"z":2}');
  expect(reads).toEqual(['a', 'z', 'child']);
});

it('continues to reject nonserializable input rather than producing a partial content fence', () => {
  expect(() => canonicalEconomy({ value: 1n })).toThrow();
  const circular = {}; circular.self = circular;
  expect(() => canonicalEconomy(circular)).toThrow();
});
