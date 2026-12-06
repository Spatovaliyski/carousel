import { useCallback, useEffect, useState } from 'react';
import { fetchPicsumPage, PAGE_SIZE, type PicsumImage } from '../services/picsum';

type FetchPage = (page: number, signal: AbortSignal) => Promise<PicsumImage[]>;

interface PhotosState {
  readonly images: readonly PicsumImage[];
  readonly status: 'pending' | 'success' | 'error';
  readonly complete: boolean;
}

const START: PhotosState = { images: [], status: 'pending', complete: false };
const BATCH = 10;
const RETRIES = 2;
const RETRY_MS = 500;

const sleep = (ms: number, signal: AbortSignal) =>
  new Promise<void>((resolve, reject) => {
    const timer = setTimeout(resolve, ms);
    signal.addEventListener('abort', () => {
      clearTimeout(timer);
      reject(new Error('aborted'));
    });
  });

async function withRetry<T>(task: () => Promise<T>, signal: AbortSignal): Promise<T> {
  for (let attempt = 0; ; attempt++) {
    try {
      return await task();
    } catch (error) {
      if (attempt >= RETRIES) throw error;
      await sleep(RETRY_MS * 2 ** attempt, signal);
    }
  }
}

export function usePhotos(fetchPage: FetchPage = fetchPicsumPage) {
  const [state, setState] = useState<PhotosState>(START);
  const [run, setRun] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    const load = async () => {
      let images: PicsumImage[] = [];
      const seen = new Set<string>();
      for (let first = 1; ; first += BATCH) {
        const pages = await Promise.all(
          Array.from({ length: BATCH }, (_, i) => withRetry(() => fetchPage(first + i, signal), signal)),
        );
        // A fetch that ignores the signal can still resolve after an abort.
        signal.throwIfAborted();
        const fresh = pages.flat().filter((image) => !seen.has(image.id) && seen.add(image.id));
        images = [...images, ...fresh];
        const complete = pages.some((rows) => rows.length < PAGE_SIZE);
        setState({ images, status: 'success', complete });
        if (complete) return;
      }
    };
    load().catch(() => {
      if (signal.aborted) return;
      setState((s) => (s.images.length > 0 ? { ...s, complete: true } : { ...s, status: 'error' }));
    });
    return () => {
      controller.abort();
    };
  }, [fetchPage, run]);

  const retry = useCallback(() => {
    setState(START);
    setRun((n) => n + 1);
  }, []);

  return { ...state, retry };
}
