export interface PicsumImage {
  readonly id: string;
  readonly author: string;
  readonly width: number;
  readonly height: number;
}

const LIST_URL = 'https://picsum.photos/v2/list';
export const PAGE_SIZE = 100;

const positive = (value: unknown): value is number => typeof value === 'number' && value > 0;

export function isPicsumImage(value: unknown): value is PicsumImage {
  if (typeof value !== 'object' || value === null) return false;
  const row = value as Record<string, unknown>;
  return typeof row.id === 'string' && typeof row.author === 'string' && positive(row.width) && positive(row.height);
}

export async function fetchPicsumPage(
  page: number,
  signal?: AbortSignal,
  fetchImpl: typeof fetch = (...args) => fetch(...args),
): Promise<PicsumImage[]> {
  const res = await fetchImpl(`${LIST_URL}?page=${page}&limit=${PAGE_SIZE}`, { signal: signal ?? null });
  if (!res.ok) throw new Error(`Picsum list failed: ${res.status}`);
  const body: unknown = await res.json();
  if (!Array.isArray(body)) throw new Error('Picsum list: unexpected payload');
  const seen = new Set<string>();
  return body.filter(isPicsumImage).flatMap(({ id, author, width, height }) => {
    if (seen.has(id)) return [];
    seen.add(id);
    return [{ id, author, width, height }];
  });
}

export const picsumSrc = (image: PicsumImage, width: number): string =>
  `https://picsum.photos/id/${image.id}/${width}/${Math.round((width * image.height) / image.width)}`;
