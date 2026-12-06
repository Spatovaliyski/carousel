import { fetchPicsumPage, isPicsumImage, PAGE_SIZE, picsumSrc } from './picsum';

const row = (id: string) => ({ id, author: `Author ${id}`, width: 3000, height: 2000, url: 'u', download_url: 'd' });

const respond = (body: unknown, ok = true, status = 200) =>
  jest.fn().mockResolvedValue({ ok, status, json: () => Promise.resolve(body) });

describe('isPicsumImage', () => {
  it('accepts a complete row', () => {
    expect(isPicsumImage(row('1'))).toBe(true);
  });

  it.each([
    ['null', null],
    ['a string', 'x'],
    ['a missing id', { author: 'a', width: 1, height: 1 }],
    ['a numeric id', { id: 1, author: 'a', width: 1, height: 1 }],
    ['a missing author', { id: '1', width: 1, height: 1 }],
    ['a zero width', { id: '1', author: 'a', width: 0, height: 1 }],
    ['a string height', { id: '1', author: 'a', width: 1, height: '1' }],
    ['a negative height', { id: '1', author: 'a', width: 1, height: -1 }],
  ])('rejects %s', (_label, value) => {
    expect(isPicsumImage(value)).toBe(false);
  });
});

describe('fetchPicsumPage', () => {
  it('requests one page of the list and keeps only valid rows, mapped to our shape', async () => {
    const fetchImpl = respond([row('7'), { broken: true }]);
    const signal = new AbortController().signal;
    await expect(fetchPicsumPage(3, signal, fetchImpl)).resolves.toEqual([
      { id: '7', author: 'Author 7', width: 3000, height: 2000 },
    ]);
    expect(fetchImpl).toHaveBeenCalledWith(`https://picsum.photos/v2/list?page=3&limit=${PAGE_SIZE}`, { signal });
  });

  it('drops duplicate ids', async () => {
    const fetchImpl = respond([row('1'), row('1'), row('2')]);
    await expect(fetchPicsumPage(1, undefined, fetchImpl)).resolves.toHaveLength(2);
    expect(fetchImpl).toHaveBeenCalledWith(expect.any(String), { signal: null });
  });

  it('fails on an HTTP error', async () => {
    await expect(fetchPicsumPage(1, undefined, respond([], false, 503))).rejects.toThrow('Picsum list failed: 503');
  });

  it('fails on a payload that is not a list', async () => {
    await expect(fetchPicsumPage(1, undefined, respond({ error: 'nope' }))).rejects.toThrow('unexpected payload');
  });

  it('uses the global fetch by default', async () => {
    const original = globalThis.fetch;
    globalThis.fetch = respond([row('9')]);
    await expect(fetchPicsumPage(1)).resolves.toHaveLength(1);
    globalThis.fetch = original;
  });
});

describe('picsumSrc', () => {
  it('asks for the exact width, with the height that keeps the photo uncropped', () => {
    expect(picsumSrc({ id: '42', author: 'a', width: 3000, height: 2000 }, 640)).toBe(
      'https://picsum.photos/id/42/640/427',
    );
  });
});
