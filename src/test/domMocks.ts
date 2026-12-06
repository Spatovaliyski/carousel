interface Size {
  width: number;
  height: number;
}

export function installResizeObserver() {
  const observers = new Set<FakeResizeObserver>();

  class FakeResizeObserver {
    readonly targets = new Set<Element>();
    constructor(readonly callback: ResizeObserverCallback) {
      observers.add(this);
    }
    observe(target: Element) {
      this.targets.add(target);
    }
    unobserve(target: Element) {
      this.targets.delete(target);
    }
    disconnect() {
      this.targets.clear();
      observers.delete(this);
    }
  }

  const original = globalThis.ResizeObserver;
  globalThis.ResizeObserver = FakeResizeObserver;

  return {
    resize(target: Element, { width, height }: Size) {
      for (const observer of [...observers]) {
        if (!observer.targets.has(target)) continue;
        const entry = { target, contentRect: { width, height } as DOMRectReadOnly } as ResizeObserverEntry;
        observer.callback([entry], observer);
      }
    },
    get count() {
      return observers.size;
    },
    restore() {
      globalThis.ResizeObserver = original;
    },
  };
}

export function installIntersectionObserver() {
  const observers = new Set<FakeIntersectionObserver>();

  class FakeIntersectionObserver {
    readonly targets = new Set<Element>();
    constructor(readonly callback: IntersectionObserverCallback) {
      observers.add(this);
    }
    observe(target: Element) {
      this.targets.add(target);
    }
    disconnect() {
      this.targets.clear();
      observers.delete(this);
    }
  }

  const original = globalThis.IntersectionObserver;
  globalThis.IntersectionObserver = FakeIntersectionObserver as unknown as typeof IntersectionObserver;

  return {
    intersect(target: Element, isIntersecting: boolean) {
      for (const observer of [...observers]) {
        if (!observer.targets.has(target)) continue;
        const entry = { target, isIntersecting } as IntersectionObserverEntry;
        observer.callback([entry], observer as unknown as IntersectionObserver);
      }
    },
    get count() {
      return observers.size;
    },
    restore() {
      globalThis.IntersectionObserver = original;
    },
  };
}

export function installMatchMedia() {
  const listeners = new Set<() => void>();
  const original = window.matchMedia;
  window.matchMedia = ((query: string) => ({
    media: query,
    matches: true,
    addEventListener: (_type: string, listener: () => void) => listeners.add(listener),
    removeEventListener: (_type: string, listener: () => void) => listeners.delete(listener),
  })) as unknown as typeof window.matchMedia;

  return {
    setDpr(dpr: number) {
      Object.defineProperty(window, 'devicePixelRatio', { value: dpr, configurable: true });
      for (const listener of [...listeners]) listener();
    },
    get listenerCount() {
      return listeners.size;
    },
    restore() {
      window.matchMedia = original;
      Object.defineProperty(window, 'devicePixelRatio', { value: 1, configurable: true });
    },
  };
}

interface PendingDecode {
  readonly src: string;
  readonly fetchPriority: string;
  resolve(): void;
  reject(): void;
}

export function installImage() {
  const pending: PendingDecode[] = [];

  class FakeImage {
    decoding = '';
    fetchPriority = '';
    src = '';
    decode() {
      return new Promise<void>((resolve, reject) => {
        pending.push({ src: this.src, fetchPriority: this.fetchPriority, resolve, reject });
      });
    }
  }

  const original = globalThis.Image;
  globalThis.Image = FakeImage as unknown as typeof Image;

  return {
    pending,
    restore() {
      globalThis.Image = original;
    },
  };
}

// requireActual: the real setImmediate, even under fake timers.
export const flushPromises = () =>
  new Promise<void>((resolve) => jest.requireActual<typeof globalThis>('timers').setImmediate(resolve));

export function pointerEvent(
  type: 'pointerdown' | 'pointermove' | 'pointerup' | 'pointercancel',
  { x = 0, id = 1, kind = 'mouse', button = 0 }: { x?: number; id?: number; kind?: string; button?: number } = {},
): PointerEvent {
  const event = new MouseEvent(type, { bubbles: true, cancelable: true, clientX: x, button });
  Object.defineProperties(event, { pointerId: { value: id }, pointerType: { value: kind } });
  return event as PointerEvent;
}
