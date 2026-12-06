import { act, render, screen } from '@testing-library/react';
import { renderToString } from 'react-dom/server';
import { installMatchMedia } from '../../test/domMocks';
import { useDevicePixelRatio } from './useDevicePixelRatio';

function Probe() {
  return <output>{useDevicePixelRatio()}</output>;
}

describe('useDevicePixelRatio', () => {
  let media: ReturnType<typeof installMatchMedia>;

  beforeEach(() => {
    media = installMatchMedia();
  });

  afterEach(() => {
    media.restore();
  });

  it('reads the current ratio', () => {
    render(<Probe />);
    expect(screen.getByRole('status')).toHaveTextContent('1');
  });

  it('updates when the window moves to a screen with another density, more than once', () => {
    render(<Probe />);
    act(() => {
      media.setDpr(2);
    });
    expect(screen.getByRole('status')).toHaveTextContent('2');
    act(() => {
      media.setDpr(3);
    });
    expect(screen.getByRole('status')).toHaveTextContent('3');
  });

  it('stops listening on unmount', () => {
    const { unmount } = render(<Probe />);
    expect(media.listenerCount).toBe(1);
    unmount();
    expect(media.listenerCount).toBe(0);
  });

  it('renders 1 on the server', () => {
    expect(renderToString(<Probe />)).toContain('>1<');
  });
});
