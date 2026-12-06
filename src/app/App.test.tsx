import { act, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { App } from './App';
import { installImage, installMatchMedia, installResizeObserver } from '../test/domMocks';

const rows = (n: number, from = 0) =>
  Array.from({ length: n }, (_, i) => ({
    id: String(from + i),
    author: `Author ${from + i}`,
    width: 3000,
    height: 2000,
  }));

type Respond = () => Promise<unknown>;

const ok =
  (body: unknown): Respond =>
  () =>
    Promise.resolve({ ok: true, json: () => Promise.resolve(body) });
const fail: Respond = () => Promise.resolve({ ok: false, status: 503, json: () => Promise.resolve(null) });

function mockFetch(pages: Record<number, Respond>) {
  globalThis.fetch = jest.fn((url: string) => {
    const page = Number(new URL(url).searchParams.get('page'));
    return (pages[page] ?? ok([]))();
  }) as unknown as typeof fetch;
}

describe('App', () => {
  let ro: ReturnType<typeof installResizeObserver>;
  let media: ReturnType<typeof installMatchMedia>;
  let images: ReturnType<typeof installImage>;
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    ro = installResizeObserver();
    media = installMatchMedia();
    images = installImage();
  });

  afterEach(() => {
    ro.restore();
    media.restore();
    images.restore();
    globalThis.fetch = originalFetch;
    jest.useRealTimers();
  });

  const sizeGallery = async () => {
    const gallery = await screen.findByRole('region', { name: 'Photo gallery' });
    act(() => {
      ro.resize(gallery, { width: 1200, height: 400 });
    });
    return gallery;
  };

  it('loads photos into the gallery', async () => {
    mockFetch({ 1: ok(rows(30)) });
    render(<App />);
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Every photo at its true shape.');
    expect(screen.getByRole('status')).toHaveTextContent('Loading photos');
    await sizeGallery();
    expect(screen.getAllByRole('img', { name: 'Photo by Author 0' })[0]).toBeInTheDocument();
  });

  it('offers a retry when the list cannot be loaded', async () => {
    jest.useFakeTimers();
    const pages: Record<number, Respond> = { 1: fail };
    mockFetch(pages);
    render(<App />);
    await act(async () => {
      await jest.advanceTimersByTimeAsync(2000);
    });
    const alert = screen.getByRole('alert');
    expect(alert).toHaveTextContent('Photos could not be loaded.');
    pages[1] = ok(rows(30));
    act(() => {
      within(alert).getByRole('button', { name: 'Try again' }).click();
    });
    await act(async () => {
      await jest.advanceTimersByTimeAsync(0);
    });
    expect(screen.getByRole('region', { name: 'Photo gallery' })).toBeInTheDocument();
  });

  it('switches between a dozen, a thousand and ten thousand photos', async () => {
    mockFetch({ 1: ok(rows(30)) });
    render(<App />);
    await sizeGallery();
    const sizes = screen.getByRole('group', { name: 'Number of photos' });
    expect(within(sizes).getByRole('button', { name: '1,000' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getAllByRole('group', { name: '1 of 1000', hidden: true })[0]).toBeInTheDocument();
    await userEvent.click(within(sizes).getByRole('button', { name: '12' }));
    expect(screen.getAllByRole('group', { name: '1 of 12', hidden: true })[0]).toBeInTheDocument();
    await userEvent.click(within(sizes).getByRole('button', { name: '10,000' }));
    expect(screen.getAllByRole('group', { name: '1 of 10000', hidden: true })[0]).toBeInTheDocument();
  });

  it('waits until there are enough photos for the chosen size', async () => {
    const pages: Record<number, Respond> = {};
    for (let n = 1; n <= 10; n++) pages[n] = ok(rows(100, (n - 1) * 100));
    for (let n = 11; n <= 20; n++) pages[n] = () => new Promise(() => {});
    mockFetch(pages);
    render(<App />);
    await sizeGallery();
    expect(screen.getAllByRole('group', { name: '1 of 1000', hidden: true })[0]).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: '10,000' }));
    expect(screen.getByRole('status')).toHaveTextContent('Loading photos');
    await userEvent.click(screen.getByRole('button', { name: '12' }));
    expect(screen.getByRole('region', { name: 'Photo gallery' })).toBeInTheDocument();
  });

  it('shows live stats under the gallery', async () => {
    mockFetch({ 1: ok(rows(30)) });
    render(<App />);
    await sizeGallery();
    expect(await screen.findByRole('region', { name: 'Live stats' })).toHaveTextContent('of 1,000');
  });
});
