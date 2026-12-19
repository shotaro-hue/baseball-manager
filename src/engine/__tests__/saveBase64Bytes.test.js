import { expect, it } from 'vitest';
import { decodeSaveBase64, compressRootJson, decodeRootJson } from '../saveRootBodies';

it('preserves every byte, empty input and the existing atob whitespace/padding behavior', () => {
  const bytes = Uint8Array.from({ length: 256 }, (_, i) => i);
  const encoded = btoa(String.fromCharCode(...bytes));
  expect(decodeSaveBase64(encoded)).toEqual(bytes);
  expect(decodeSaveBase64(` \n${encoded.slice(0, 40)}\t${encoded.slice(40)}\r`)).toEqual(bytes);
  expect(decodeSaveBase64('')).toEqual(new Uint8Array());
  expect(decodeSaveBase64('YQ')).toEqual(new Uint8Array([97]));
  for (const malformed of ['$', 'a', 'YQ===', 'Y=Q=']) expect(() => decodeSaveBase64(malformed)).toThrow();
});

it('reads the same gzip root bytes and retains corruption detection', async () => {
  const json = JSON.stringify({ unknownLegacy: { '__key': '保全🎉\u0000' }, rows: Array.from({ length: 5000 }, (_, i) => [i, `選手${i}`]) });
  const raw = await compressRootJson(json);
  expect(raw.startsWith('gzip-json-v1:')).toBe(true);
  expect(await decodeRootJson(raw)).toBe(json);
  await expect(decodeRootJson(raw.slice(0, -1) + (raw.endsWith('A') ? 'B' : 'A'))).rejects.toThrow('invalid_root_encoding');
});
