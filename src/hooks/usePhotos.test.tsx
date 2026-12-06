import { act, renderHook, waitFor } from '@testing-library/react';
import { PAGE_SIZE, type PicsumImage } from '../services/picsum';
import { usePhotos } from './usePhotos';

const page = (start: number, count: number): PicsumImage[] =>
  Array.from({ length: count }, (_, i) => ({ id: String(start + i), author: 'A', width: 3, height: 2 }));

const never = () => new Promise<PicsumImage[]>(() => {});

describe('usePhotos', () => {
  afterEach(() => {
    jest.useRealTimers();
  });

  it('starts pending with no images', () => {
    const { result } = renderHook(() => usePhotos(never));
    expect(result.current).toMatchObject({ status: 'pending', images: [], complete: false });
  });

  it('fetches ten pages at a time, in parallel, until a short page', async () => {
    const fetchPage = jest.fn((n: number) =>
      Promise.resolve(n <= 12 ? page((n - 1) * PAGE_SIZE, PAGE_SIZE) : n === 13 ? page(1200, 30) : []),
    );
    const { result } = renderHook(() => usePhotos(fetchPage), { reactStrictMode: false });
    await waitFor(() => {
      expect(result.current.complete).toBe(true);
    });
    expect(result.current.status).toBe('success');
    expect(result.current.images).toHaveLength(1230);
    expect(result.current.images.map((p) => p.id).slice(0, 3)).toEqual(['0', '1', '2']);
    expect(fetchPage.mock.calls.map(([n]) => n)).toEqual(Array.from({ length: 20 }, (_, i) => i + 1));
  });

  it('keeps a photo listed on two pages once: ids key the slides', async () => {
    const fetchPage = jest.fn((n: number) => Promise.resolve(n === 1 ? page(0, 3) : n === 2 ? page(2, 3) : []));
    const { result } = renderHook(() => usePhotos(fetchPage), { reactStrictMode: false });
    await waitFor(() => {
      expect(result.current.complete).toBe(true);
    });
    expect(result.current.images.map((p) => p.id)).toEqual(['0', '1', '2', '3', '4']);
  });

  it('publishes each batch as it arrives', async () => {
    const fetchPage = jest.fn((n: number) =>
      n <= 10 ? Promise.resolve(page((n - 1) * PAGE_SIZE, PAGE_SIZE)) : new Promise<PicsumImage[]>(() => {}),
    );
    const { result } = renderHook(() => usePhotos(fetchPage));
    await waitFor(() => {
      expect(result.current.images).toHaveLength(1000);
    });
    expect(result.current).toMatchObject({ status: 'success', complete: false });
  });

  it('gives up on an aborted run, even if its request still answers', async () => {
    let answer!: (rows: PicsumImage[]) => void;
    const fetchPage = jest.fn(() => new Promise<PicsumImage[]>((resolve) => (answer = resolve)));
    const { result, unmount } = renderHook(() => usePhotos(fetchPage));
    const signal = (fetchPage.mock.calls.at(-1) as unknown as [number, AbortSignal])[1];
    unmount();
    expect(signal.aborted).toBe(true);
    answer(page(0, 5));
    await act(async () => {});
    expect(result.current.images).toEqual([]);
  });

  it('retries a failed page twice, with growing delays', async () => {
    jest.useFakeTimers();
    let failures = 2;
    const fetchPage = jest.fn((n: number) => {
      if (n === 1 && failures-- > 0) return Promise.reject(new Error('flaky'));
      return Promise.resolve(n === 1 ? page(0, 5) : []);
    });
    const page1Calls = () => fetchPage.mock.calls.filter(([n]) => n === 1).length;
    const { result } = renderHook(() => usePhotos(fetchPage), { reactStrictMode: false });
    await act(async () => {
      await jest.advanceTimersByTimeAsync(499);
    });
    expect(page1Calls()).toBe(1);
    await act(async () => {
      await jest.advanceTimersByTimeAsync(1);
    });
    expect(page1Calls()).toBe(2);
    await act(async () => {
      await jest.advanceTimersByTimeAsync(1000);
    });
    expect(page1Calls()).toBe(3);
    expect(result.current).toMatchObject({ status: 'success', complete: true });
    expect(result.current.images).toHaveLength(5);
  });

  it('reports an error when page 1 keeps failing, and can start over', async () => {
    jest.useFakeTimers();
    const fetchPage = jest.fn().mockRejectedValue(new Error('offline'));
    const { result } = renderHook(() => usePhotos(fetchPage), { reactStrictMode: false });
    await act(async () => {
      await jest.advanceTimersByTimeAsync(2000);
    });
    expect(fetchPage.mock.calls.filter(([n]) => n === 1)).toHaveLength(3);
    expect(result.current.status).toBe('error');
    fetchPage.mockResolvedValue(page(0, 5));
    act(() => {
      result.current.retry();
    });
    expect(result.current.status).toBe('pending');
    await act(async () => {
      await jest.advanceTimersByTimeAsync(0);
    });
    expect(result.current).toMatchObject({ status: 'success', complete: true });
  });

  it('keeps what arrived when a later batch keeps failing', async () => {
    jest.useFakeTimers();
    const fetchPage = jest.fn((n: number) =>
      n <= 10 ? Promise.resolve(page((n - 1) * PAGE_SIZE, PAGE_SIZE)) : Promise.reject(new Error('offline')),
    );
    const { result } = renderHook(() => usePhotos(fetchPage), { reactStrictMode: false });
    await act(async () => {
      await jest.advanceTimersByTimeAsync(2000);
    });
    expect(result.current).toMatchObject({ status: 'success', complete: true });
    expect(result.current.images).toHaveLength(10 * PAGE_SIZE);
  });

  it('stops waiting to retry when unmounted', async () => {
    jest.useFakeTimers();
    const fetchPage = jest.fn().mockRejectedValue(new Error('offline'));
    const { unmount } = renderHook(() => usePhotos(fetchPage), { reactStrictMode: false });
    await act(async () => {
      await jest.advanceTimersByTimeAsync(100);
    });
    unmount();
    await jest.advanceTimersByTimeAsync(5000);
    expect(fetchPage).toHaveBeenCalledTimes(10);
  });

  it('uses the Picsum adapter by default', async () => {
    const original = globalThis.fetch;
    globalThis.fetch = jest.fn().mockResolvedValue({ ok: true, json: () => Promise.resolve([]) });
    const { result } = renderHook(() => usePhotos());
    await waitFor(() => {
      expect(result.current.complete).toBe(true);
    });
    expect(globalThis.fetch).toHaveBeenCalledWith(expect.stringContaining('page=1'), expect.anything());
    globalThis.fetch = original;
  });
});
