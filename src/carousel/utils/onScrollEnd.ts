const QUIET_MS = 150;

export function onScrollEnd(
  el: HTMLElement,
  callback: () => void,
  supportsNative: boolean = 'onscrollend' in window,
): () => void {
  if (supportsNative) {
    el.addEventListener('scrollend', callback);
    return () => {
      el.removeEventListener('scrollend', callback);
    };
  }

  // No native scrollend (Safari before 26.2): wait for a quiet spell with no finger on the screen.
  let timer: ReturnType<typeof setTimeout> | undefined;
  let touching = false;
  const arm = () => {
    clearTimeout(timer);
    timer = setTimeout(() => {
      if (!touching) callback();
    }, QUIET_MS);
  };
  const down = () => {
    touching = true;
  };
  const up = () => {
    touching = false;
    arm();
  };

  el.addEventListener('scroll', arm, { passive: true });
  el.addEventListener('touchstart', down, { passive: true });
  el.addEventListener('touchend', up, { passive: true });
  return () => {
    clearTimeout(timer);
    el.removeEventListener('scroll', arm);
    el.removeEventListener('touchstart', down);
    el.removeEventListener('touchend', up);
  };
}
