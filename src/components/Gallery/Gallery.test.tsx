import { act, render, screen } from '@testing-library/react';
import { createRef } from 'react';
import type { CarouselDebug } from '../../carousel';
import { Gallery } from './Gallery';
import { installImage, installMatchMedia, installResizeObserver } from '../../test/domMocks';
import { expandDataset } from '../../utils/dataset';

const photos = expandDataset(
  [
    { id: '10', author: 'Ada', width: 3000, height: 2000 },
    { id: '11', author: 'Grace', width: 2000, height: 3000 },
    { id: '12', author: 'Linus', width: 1000, height: 1000 },
  ],
  3,
);

describe('Gallery', () => {
  let ro: ReturnType<typeof installResizeObserver>;
  let media: ReturnType<typeof installMatchMedia>;
  let images: ReturnType<typeof installImage>;

  beforeEach(() => {
    ro = installResizeObserver();
    media = installMatchMedia();
    images = installImage();
  });

  afterEach(() => {
    ro.restore();
    media.restore();
    images.restore();
  });

  const mount = () => {
    const debugRef = createRef<CarouselDebug>();
    render(<Gallery photos={photos} debugRef={debugRef} />);
    act(() => {
      ro.resize(screen.getByRole('region', { name: 'Photo gallery' }), { width: 1200, height: 400 });
    });
    return debugRef;
  };

  it('shows every photo uncropped at the row height, with its position and shape', () => {
    mount();
    const ada = screen.getAllByRole('img', { name: 'Photo by Ada' });
    expect(ada[0]).toHaveAttribute('src', 'https://picsum.photos/id/10/640/427');
    expect(screen.getAllByText('#0001')[0]).toBeInTheDocument();
    expect(screen.getAllByText('3:2')[0]).toBeInTheDocument();
    expect(screen.getAllByText('2:3')[0]).toBeInTheDocument();
  });

  it('loads what is on screen at high priority', () => {
    mount();
    const priorities = screen.getAllByRole('img').map((img) => img.getAttribute('fetchpriority'));
    expect(priorities).toContain('high');
  });

  it('exposes the carousel stats', () => {
    const debugRef = mount();
    expect(debugRef.current!.getStats().items).toBe(3);
  });
});
